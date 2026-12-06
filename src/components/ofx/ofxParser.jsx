/**
 * Parse OFX (Open Financial Exchange) file content.
 * OFX files use SGML-like tags (not valid XML).
 * We extract STMTTRN (Statement Transaction) entries.
 * 
 * Each STMTTRN contains:
 *  - TRNTYPE: DEBIT, CREDIT, CHECK, DEP, XFER, etc.
 *  - DTPOSTED: Date posted (YYYYMMDD or YYYYMMDDHHMMSS)
 *  - TRNAMT: Amount (positive = credit, negative = debit)
 *  - FITID: Financial institution transaction ID (unique)
 *  - NAME: Payee name
 *  - MEMO: Memo / description
 *  - CHECKNUM: Check number (optional)
 * 
 * We also extract account info from BANKACCTFROM or CCACCTFROM:
 *  - BANKID, ACCTID, ACCTTYPE
 */

function getTagValue(content, tag) {
  // Match both self-closing style <TAG>value and <TAG>value</TAG>
  const regex = new RegExp(`<${tag}>([^<\\n\\r]*)`, 'i');
  const match = content.match(regex);
  return match ? match[1].trim() : '';
}

function parseOFXDate(dateStr) {
  if (!dateStr) return null;
  // OFX dates: YYYYMMDD or YYYYMMDDHHMMSS or YYYYMMDD[HHMMSS.XXX:GMT]
  const clean = dateStr.replace(/\[.*\]/, '').trim();
  const year = clean.substring(0, 4);
  const month = clean.substring(4, 6);
  const day = clean.substring(6, 8);
  if (!year || !month || !day) return null;
  return `${year}-${month}-${day}`;
}

function mapTrnType(trnType) {
  const type = (trnType || '').toUpperCase();
  // CREDIT, DEP, INT, DIV = entrada
  // DEBIT, CHECK, PAYMENT, FEE, SRVCHG, XFER (negative) = saida
  const creditTypes = ['CREDIT', 'DEP', 'INT', 'DIV', 'DIRECTDEP'];
  const debitTypes = ['DEBIT', 'CHECK', 'PAYMENT', 'FEE', 'SRVCHG', 'ATM', 'POS', 'DIRECTDEBIT'];
  
  if (creditTypes.includes(type)) return 'entrada';
  if (debitTypes.includes(type)) return 'saida';
  return null; // Will be determined by amount sign
}

export function parseOFX(content) {
  const result = {
    bankId: '',
    acctId: '',
    acctType: '',
    startDate: '',
    endDate: '',
    transactions: []
  };

  // Extract account info
  const acctSection = content.match(/<BANKACCTFROM>([\s\S]*?)(?:<\/BANKACCTFROM>|<BANKTRANLIST>)/i) 
    || content.match(/<CCACCTFROM>([\s\S]*?)(?:<\/CCACCTFROM>|<BANKTRANLIST>)/i);
  
  if (acctSection) {
    result.bankId = getTagValue(acctSection[1], 'BANKID');
    result.acctId = getTagValue(acctSection[1], 'ACCTID');
    result.acctType = getTagValue(acctSection[1], 'ACCTTYPE');
  }

  // Extract date range
  const tranList = content.match(/<BANKTRANLIST>([\s\S]*?)(?:<\/BANKTRANLIST>|$)/i);
  if (tranList) {
    result.startDate = parseOFXDate(getTagValue(tranList[1], 'DTSTART'));
    result.endDate = parseOFXDate(getTagValue(tranList[1], 'DTEND'));
  }

  // Extract transactions - split by STMTTRN
  const trnMatches = content.match(/<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|(?=<\/BANKTRANLIST>))/gi);
  
  if (trnMatches) {
    result.transactions = trnMatches.map((trn, index) => {
      const trnType = getTagValue(trn, 'TRNTYPE');
      const amount = parseFloat(getTagValue(trn, 'TRNAMT') || '0');
      const mappedType = mapTrnType(trnType);
      
      // Determine tipo: if mapped from TRNTYPE use that, otherwise use amount sign
      const tipo = mappedType || (amount >= 0 ? 'entrada' : 'saida');
      
      return {
        id: `ofx_${index}`,
        trnType: trnType,
        dtPosted: parseOFXDate(getTagValue(trn, 'DTPOSTED')),
        amount: Math.abs(amount),
        originalAmount: amount,
        fitId: getTagValue(trn, 'FITID'),
        name: getTagValue(trn, 'NAME'),
        memo: getTagValue(trn, 'MEMO'),
        checkNum: getTagValue(trn, 'CHECKNUM'),
        refNum: getTagValue(trn, 'REFNUM'),
        tipo: tipo,
        // Conciliation fields
        matchedLancamento: null,
        status: 'pendente', // pendente | conciliado | criar
      };
    });
  }

  return result;
}