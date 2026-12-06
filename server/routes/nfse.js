import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { XMLParser } from 'fast-xml-parser';
import unzipper from 'unzipper';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool, sanitizeKeys, toDbValue } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { nfeUpload } from './uploads.js';
import { getUserAllowedEmpresaIds } from './entities.js';
import { safeText, safeNum, autoRegisterSupplierFromNFe } from './nfe.js';
import { safeErr } from '../utils/errors.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

function parseNFSeSP(nfe) {
  const chaveNFe = nfe.ChaveNFe || {};
  const numero = safeText(chaveNFe.NumeroNFe);
  const codVerif = safeText(chaveNFe.CodigoVerificacao);
  const chaveNacional = safeText(chaveNFe.ChaveNotaNacional);
  const chaveAcesso = chaveNacional || `SP_${safeText(chaveNFe.InscricaoPrestador)}_${numero}_${codVerif}`;
  const dhEmi = safeText(nfe.DataEmissaoNFe);
  const dCompet = safeText(nfe.DataFatoGeradorNFe) || dhEmi;

  const prestCnpjRaw = safeText(nfe.CPFCNPJPrestador?.CNPJ) || safeText(nfe.CPFCNPJPrestador?.CPF) || '';
  const prestCnpj = prestCnpjRaw ? prestCnpjRaw.replace(/\D/g, '').padStart(14, '0') : null;
  const prestNome = safeText(nfe.RazaoSocialPrestador) || '';
  const prestIM = safeText(chaveNFe.InscricaoPrestador) || '';
  const prestEnder = nfe.EnderecoPrestador || {};
  const prestParts = [safeText(prestEnder.TipoLogradouro), safeText(prestEnder.Logradouro), safeText(prestEnder.NumeroEndereco), safeText(prestEnder.ComplementoEndereco), safeText(prestEnder.Bairro), safeText(prestEnder.Cidade), safeText(prestEnder.UF), safeText(prestEnder.CEP)].filter(Boolean);

  const tomaCnpjRaw = safeText(nfe.CPFCNPJTomador?.CNPJ) || safeText(nfe.CPFCNPJTomador?.CPF) || '';
  const tomaCnpj = tomaCnpjRaw ? tomaCnpjRaw.replace(/\D/g, '').padStart(14, '0') : null;
  const tomaNome = safeText(nfe.RazaoSocialTomador) || '';
  const tomaEnder = nfe.EnderecoTomador || {};
  const tomaParts = [safeText(tomaEnder.TipoLogradouro), safeText(tomaEnder.Logradouro), safeText(tomaEnder.NumeroEndereco), safeText(tomaEnder.ComplementoEndereco), safeText(tomaEnder.Bairro), safeText(tomaEnder.Cidade), safeText(tomaEnder.UF), safeText(tomaEnder.CEP)].filter(Boolean);

  const vServico = safeNum(nfe.ValorServicos) || 0;
  const vDeducoes = safeNum(nfe.ValorDeducoes) || 0;
  const aliqIss = safeNum(nfe.AliquotaServicos) || 0;
  const vISSQN = safeNum(nfe.ValorISS) || safeNum(nfe.ValorISSRetido) || 0;
  const vLiquido = safeNum(nfe.ValorLiquidoNfse) || (vServico - vDeducoes);

  const descricao = safeText(nfe.Discriminacao) || safeText(nfe.DiscriminacaoServico) || '';
  const codServico = safeText(nfe.CodigoServico) || '';

  return {
    chave_acesso: chaveAcesso,
    numero,
    serie: safeText(nfe.ChaveRPS?.SerieRPS) || null,
    n_dps: safeText(nfe.ChaveRPS?.NumeroRPS) || null,
    dh_emi: dhEmi,
    d_compet: dCompet ? dCompet.split('T')[0] : null,
    dh_proc: null,
    prest_cnpj: prestCnpj,
    prest_nome: prestNome,
    prest_im: prestIM,
    prest_endereco: prestParts.length > 0 ? prestParts.join(', ') : null,
    toma_cnpj: tomaCnpj,
    toma_nome: tomaNome,
    toma_endereco: tomaParts.length > 0 ? tomaParts.join(', ') : null,
    descricao_servico: descricao,
    cod_trib_nac: null,
    cod_trib_mun: codServico,
    cod_nbs: null,
    v_servico: vServico,
    v_bc: vServico - vDeducoes,
    aliq_iss: aliqIss,
    v_issqn: vISSQN,
    v_liquido: vLiquido,
    v_trib_fed: 0,
    v_trib_est: 0,
    v_trib_mun: vISSQN,
    loc_emissao: safeText(prestEnder.Cidade) || null,
    loc_prestacao: safeText(nfe.MunicipioPrestacao) || safeText(prestEnder.Cidade) || null,
  };
}

function parseNFSeCompNfe(infNFe) {
  const numero = safeText(infNFe.NumeroNfe);
  const codVerif = safeText(infNFe.CodigoVerificacao);
  const chaveAcesso = codVerif || `COMPNFE_${numero}_${safeText(infNFe.DataEmissao)}`;
  const dhEmi = safeText(infNFe.DataEmissao);

  const prest = infNFe.PrestadorServico || {};
  const prestId = prest.IdentificacaoPrestador || prest;
  const prestCnpjRaw = safeText(prestId.CpfCnpj?.Cnpj) || safeText(prestId.Cnpj) || safeText(prest.Cnpj) || '';
  const prestCnpj = prestCnpjRaw ? prestCnpjRaw.replace(/\D/g, '').padStart(14, '0') : null;
  const prestNome = safeText(prest.RazaoSocial) || safeText(prest.NomeFantasia) || '';
  const prestEnder = prest.Endereco || {};
  const prestParts = [safeText(prestEnder.Endereco), safeText(prestEnder.Numero), safeText(prestEnder.Bairro), safeText(prestEnder.Uf), safeText(prestEnder.Cep)].filter(Boolean);

  const dps = infNFe.DeclaracaoPrestacaoServico || {};
  const toma = dps.TomadorServico || dps.Tomador || {};
  const tomaId = toma.IdentificacaoTomador || toma;
  const tomaCnpjRaw = safeText(tomaId.CpfCnpj?.Cnpj) || safeText(tomaId.Cnpj) || safeText(toma.Cnpj) || '';
  const tomaCpfRaw = safeText(tomaId.CpfCnpj?.Cpf) || safeText(tomaId.Cpf) || '';
  const tomaCnpj = tomaCnpjRaw ? tomaCnpjRaw.replace(/\D/g, '').padStart(14, '0') : (tomaCpfRaw ? tomaCpfRaw.replace(/\D/g, '').padStart(11, '0') : null);
  const tomaNome = safeText(toma.RazaoSocial) || safeText(toma.NomeFantasia) || '';
  const tomaEnder = toma.Endereco || {};
  const tomaParts = [safeText(tomaEnder.Endereco), safeText(tomaEnder.Numero), safeText(tomaEnder.Bairro), safeText(tomaEnder.Uf), safeText(tomaEnder.Cep)].filter(Boolean);

  const servico = dps.Servico || infNFe.Servico || {};
  const valores = servico.Valores || infNFe.ValoresNfe || {};
  const vServico = safeNum(valores.ValorServicos) || safeNum(valores.ValorServico) || 0;
  const vISSQN = safeNum(valores.ValorIss) || safeNum(valores.ValorISS) || 0;
  const aliqIss = safeNum(valores.Aliquota) || 0;
  const vLiquido = safeNum(valores.ValorLiquidoNfse) || vServico;
  const descricao = safeText(servico.Discriminacao) || '';
  const codServico = safeText(servico.ItemListaServico) || safeText(servico.CodigoTributacaoMunicipio) || '';

  return {
    chave_acesso: chaveAcesso,
    numero,
    serie: null,
    n_dps: null,
    dh_emi: dhEmi,
    d_compet: dhEmi ? dhEmi.split('T')[0] : null,
    dh_proc: null,
    prest_cnpj: prestCnpj,
    prest_nome: prestNome,
    prest_im: safeText(prestId.InscricaoMunicipal) || null,
    prest_endereco: prestParts.length > 0 ? prestParts.join(', ') : null,
    toma_cnpj: tomaCnpj,
    toma_nome: tomaNome,
    toma_endereco: tomaParts.length > 0 ? tomaParts.join(', ') : null,
    descricao_servico: descricao,
    cod_trib_nac: null,
    cod_trib_mun: codServico,
    cod_nbs: null,
    v_servico: vServico,
    v_bc: vServico,
    aliq_iss: aliqIss,
    v_issqn: vISSQN,
    v_liquido: vLiquido,
    v_trib_fed: 0,
    v_trib_est: 0,
    v_trib_mun: vISSQN,
    loc_emissao: null,
    loc_prestacao: safeText(servico.CodigoMunicipio) || null,
  };
}

function parseNFSeGeneric(nfe) {
  const notaFiscal = nfe.NotaFiscal || nfe;
  const cab = notaFiscal.NfeCabecario || notaFiscal.NfeCabecalho || {};
  const numero = safeText(cab.numeroNota) || safeText(cab.NumeroNota) || '';
  const codAuth = safeText(cab.codigoAutenticacao) || safeText(cab.CodigoAutenticacao) || '';
  const chaveAcesso = codAuth || `GEN_${numero}_${safeText(cab.dataEmissao)}`;
  const dhEmi = safeText(cab.dataEmissao) || safeText(cab.DataEmissao) || '';
  const dCompet = safeText(cab.dataCompetencia) || safeText(cab.DataCompetencia) || dhEmi;

  const prestDados = notaFiscal.DadosPrestador || notaFiscal.Prestador || {};
  const prestCnpjRaw = safeText(prestDados.documento) || safeText(prestDados.Documento) || safeText(prestDados.cnpj) || '';
  const prestCnpj = prestCnpjRaw ? prestCnpjRaw.replace(/\D/g, '').padStart(14, '0') : null;
  const prestNome = safeText(prestDados.razaoSocial) || safeText(prestDados.RazaoSocial) || '';
  const prestIM = safeText(prestDados.im) || safeText(prestDados.InscricaoMunicipal) || '';
  const prestParts = [safeText(prestDados.endereco), safeText(prestDados.numero), safeText(prestDados.bairro), safeText(prestDados.municipio), safeText(prestDados.uf), safeText(prestDados.cep)].filter(Boolean);

  const tomaDados = notaFiscal.DadosTomador || notaFiscal.Tomador || {};
  const tomaCnpjRaw = safeText(tomaDados.documento) || safeText(tomaDados.Documento) || safeText(tomaDados.cnpj) || '';
  const tomaCnpj = tomaCnpjRaw ? tomaCnpjRaw.replace(/\D/g, '').padStart(14, '0') : null;
  const tomaNome = safeText(tomaDados.razaoSocial) || safeText(tomaDados.RazaoSocial) || '';
  const tomaParts = [safeText(tomaDados.endereco), safeText(tomaDados.numero), safeText(tomaDados.bairro), safeText(tomaDados.municipio), safeText(tomaDados.uf), safeText(tomaDados.cep)].filter(Boolean);

  const servDados = notaFiscal.DadosServico || notaFiscal.Servico || notaFiscal.ItensServico || {};
  const vServico = safeNum(notaFiscal.ValorTotalNota || cab.valorTotalNota) || safeNum(servDados.valorServico || servDados.ValorServicos) || 0;
  const aliqIss = safeNum(servDados.aliquota || servDados.Aliquota) || 0;
  const vISSQN = safeNum(servDados.valorISS || servDados.ValorIss || notaFiscal.ValorISS) || 0;
  const descricao = safeText(servDados.discriminacao || servDados.Discriminacao || notaFiscal.Discriminacao) || '';
  const codServico = safeText(servDados.codigoServico || servDados.ItemListaServico) || '';

  return {
    chave_acesso: chaveAcesso,
    numero,
    serie: null,
    n_dps: null,
    dh_emi: dhEmi,
    d_compet: dCompet ? dCompet.split('T')[0] : null,
    dh_proc: null,
    prest_cnpj: prestCnpj,
    prest_nome: prestNome,
    prest_im: prestIM,
    prest_endereco: prestParts.length > 0 ? prestParts.join(', ') : null,
    toma_cnpj: tomaCnpj,
    toma_nome: tomaNome,
    toma_endereco: tomaParts.length > 0 ? tomaParts.join(', ') : null,
    descricao_servico: descricao,
    cod_trib_nac: null,
    cod_trib_mun: codServico,
    cod_nbs: null,
    v_servico: vServico,
    v_bc: vServico,
    aliq_iss: aliqIss,
    v_issqn: vISSQN,
    v_liquido: vServico,
    v_trib_fed: 0,
    v_trib_est: 0,
    v_trib_mun: vISSQN,
    loc_emissao: safeText(prestDados.municipio) || null,
    loc_prestacao: safeText(servDados.municipioPrestacao || servDados.MunicipioPrestacao) || safeText(prestDados.municipio) || null,
  };
}

function parseNFSeABRASF(infNfse) {
  const numero = safeText(infNfse.Numero);
  const codVerif = safeText(infNfse.CodigoVerificacao);
  const dataEmissao = safeText(infNfse.DataEmissao);
  const competencia = safeText(infNfse.Competencia);
  
  const chaveAcesso = safeText(infNfse['@_Id']) || codVerif || `ABRASF_${numero}_${dataEmissao}`;

  const prest = infNfse.PrestadorServico || infNfse.Prestador || {};
  const prestId = prest.IdentificacaoPrestador || {};
  const prestCnpjRaw = safeText(prestId.CpfCnpj?.Cnpj) || safeText(prestId.Cnpj) || safeText(prest.Cnpj) || '';
  const prestCpfRaw = safeText(prestId.CpfCnpj?.Cpf) || '';
  const prestCnpj = prestCnpjRaw ? prestCnpjRaw.replace(/\D/g, '').padStart(14, '0') : (prestCpfRaw ? prestCpfRaw.replace(/\D/g, '').padStart(11, '0') : null);
  const prestNome = safeText(prest.RazaoSocial) || safeText(prest.NomeFantasia) || '';
  const prestIM = safeText(prestId.InscricaoMunicipal) || safeText(prest.InscricaoMunicipal) || '';
  const prestEnder = prest.Endereco || {};
  const prestParts = [safeText(prestEnder.Endereco), safeText(prestEnder.Numero), safeText(prestEnder.Complemento), safeText(prestEnder.Bairro), safeText(prestEnder.CodigoMunicipio), safeText(prestEnder.Uf), safeText(prestEnder.Cep)].filter(Boolean);

  const toma = infNfse.TomadorServico || infNfse.Tomador || {};
  const tomaId = toma.IdentificacaoTomador || {};
  const tomaCnpjRaw = safeText(tomaId.CpfCnpj?.Cnpj) || safeText(tomaId.Cnpj) || safeText(toma.Cnpj) || '';
  const tomaCpfRaw = safeText(tomaId.CpfCnpj?.Cpf) || safeText(tomaId.Cpf) || '';
  const tomaCnpj = tomaCnpjRaw ? tomaCnpjRaw.replace(/\D/g, '').padStart(14, '0') : (tomaCpfRaw ? tomaCpfRaw.replace(/\D/g, '').padStart(11, '0') : null);
  const tomaNome = safeText(toma.RazaoSocial) || safeText(toma.NomeFantasia) || '';
  const tomaEnder = toma.Endereco || {};
  const tomaParts = [safeText(tomaEnder.Endereco), safeText(tomaEnder.Numero), safeText(tomaEnder.Complemento), safeText(tomaEnder.Bairro), safeText(tomaEnder.CodigoMunicipio), safeText(tomaEnder.Uf), safeText(tomaEnder.Cep)].filter(Boolean);

  const servico = infNfse.Servico || infNfse.DeclaracaoPrestacaoServico?.Servico || {};
  const valores = servico.Valores || {};
  const vServico = safeNum(valores.ValorServicos) || safeNum(valores.ValorLiquidoNfse) || 0;
  const vBC = safeNum(valores.BaseCalculo) || 0;
  const aliqIss = safeNum(valores.Aliquota) || 0;
  const vISSQN = safeNum(valores.ValorIss) || safeNum(valores.ValorIssRetido) || 0;
  const vLiquido = safeNum(valores.ValorLiquidoNfse) || vServico;
  const descricaoServico = safeText(servico.Discriminacao) || safeText(servico.xDescServ) || '';
  const codTribMun = safeText(servico.ItemListaServico) || safeText(servico.CodigoTributacaoMunicipio) || '';
  const codNBS = safeText(servico.CodigoCnae) || '';

  let dhEmi = dataEmissao;
  let dCompet = competencia;
  if (dCompet && dCompet.length === 10) {
  } else if (dCompet && dCompet.includes('T')) {
    dCompet = dCompet.split('T')[0];
  }

  return {
    chave_acesso: chaveAcesso,
    numero,
    serie: null,
    n_dps: null,
    dh_emi: dhEmi,
    d_compet: dCompet || (dhEmi ? dhEmi.split('T')[0] : null),
    dh_proc: null,
    prest_cnpj: prestCnpj,
    prest_nome: prestNome,
    prest_im: prestIM,
    prest_endereco: prestParts.length > 0 ? prestParts.join(', ') : null,
    toma_cnpj: tomaCnpj,
    toma_nome: tomaNome,
    toma_endereco: tomaParts.length > 0 ? tomaParts.join(', ') : null,
    descricao_servico: descricaoServico,
    cod_trib_nac: null,
    cod_trib_mun: codTribMun,
    cod_nbs: codNBS,
    v_servico: vServico,
    v_bc: vBC,
    aliq_iss: aliqIss,
    v_issqn: vISSQN,
    v_liquido: vLiquido,
    v_trib_fed: 0,
    v_trib_est: 0,
    v_trib_mun: vISSQN,
    loc_emissao: safeText(infNfse.OrgaoGerador?.CodigoMunicipio) || null,
    loc_prestacao: safeText(servico.CodigoMunicipio) || safeText(servico.MunicipioPrestacaoServico) || null,
  };
}

function parseNFSeXml(xmlContent) {
  const parser = new XMLParser({
    removeNSPrefix: true,
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    parseTagValue: false,
    parseAttributeValue: false,
  });
  const parsed = parser.parse(xmlContent);

  let infNFSe;
  if (parsed.NFSe) {
    infNFSe = parsed.NFSe.infNFSe;
  } else if (parsed.compNfse && parsed.compNfse.NFSe) {
    infNFSe = parsed.compNfse.NFSe.infNFSe;
  } else {
    const rootKeys = Object.keys(parsed);
    for (const k of rootKeys) {
      if (parsed[k]?.NFSe?.infNFSe) { infNFSe = parsed[k].NFSe.infNFSe; break; }
      if (parsed[k]?.infNFSe) { infNFSe = parsed[k].infNFSe; break; }
    }
  }

  if (!infNFSe) {
    const rootKeys = Object.keys(parsed);
    function findDeepKeys(obj, depth = 0, prefix = '') {
      if (!obj || typeof obj !== 'object' || depth > 3) return [];
      const result = [];
      for (const k of Object.keys(obj)) {
        const path = prefix ? `${prefix}.${k}` : k;
        result.push(path);
        if (typeof obj[k] === 'object' && obj[k] !== null) {
          result.push(...findDeepKeys(obj[k], depth + 1, path));
        }
      }
      return result;
    }
    const paths = findDeepKeys(parsed);
    console.log('NFS-e XML structure debug - root keys:', rootKeys, 'deep paths (first 30):', paths.slice(0, 30));
    
    if (parsed.NFe && parsed.NFe.ChaveNFe) {
      return parseNFSeSP(parsed.NFe);
    }
    
    if (parsed.CompNfe?.Nfe?.InfNFe) {
      return parseNFSeCompNfe(parsed.CompNfe.Nfe.InfNFe);
    }
    
    if (parsed.nfe?.NotaFiscal) {
      return parseNFSeGeneric(parsed.nfe);
    }

    function findInfNfse(obj, depth = 0) {
      if (!obj || typeof obj !== 'object' || depth > 6) return null;
      if (obj.InfNfse) return obj.InfNfse;
      if (obj.Nfse?.InfNfse) return obj.Nfse.InfNfse;
      for (const val of Object.values(obj)) {
        if (val && typeof val === 'object') {
          const found = findInfNfse(val, depth + 1);
          if (found) return found;
        }
      }
      return null;
    }
    
    const infNFSeABRASF = findInfNfse(parsed);
    if (infNFSeABRASF) {
      return parseNFSeABRASF(infNFSeABRASF);
    }

    function findInfNFe(obj, depth = 0) {
      if (!obj || typeof obj !== 'object' || depth > 6) return null;
      if (obj.InfNFe && (obj.InfNFe.PrestadorServico || obj.InfNFe.DeclaracaoPrestacaoServico)) return obj.InfNFe;
      for (const val of Object.values(obj)) {
        if (val && typeof val === 'object') {
          const found = findInfNFe(val, depth + 1);
          if (found) return found;
        }
      }
      return null;
    }
    
    const infNFeFound = findInfNFe(parsed);
    if (infNFeFound) {
      return parseNFSeCompNfe(infNFeFound);
    }

    if (parsed.NFe && (parsed.NFe.CPFCNPJPrestador || parsed.NFe.RazaoSocialPrestador || parsed.NFe.ValorServicos)) {
      return parseNFSeSP(parsed.NFe);
    }

    for (const k of rootKeys) {
      const node = parsed[k];
      if (node && typeof node === 'object' && (node.NotaFiscal || node.NfeCabecario || node.DadosPrestador)) {
        return parseNFSeGeneric(node);
      }
    }
    
    throw new Error('Estrutura XML não reconhecida como NFS-e');
  }

  const chaveAcesso = safeText(infNFSe['@_Id']) || '';
  const numero = safeText(infNFSe.nNFSe);
  const locEmissao = safeText(infNFSe.xLocEmi);
  const locPrestacao = safeText(infNFSe.xLocPrestacao);
  const dhProc = safeText(infNFSe.dhProc);

  const emit = infNFSe.emit || {};
  const emitEnder = emit.enderNac || {};
  const emitParts = [safeText(emitEnder.xLgr), safeText(emitEnder.nro), safeText(emitEnder.xCpl), safeText(emitEnder.xBairro), safeText(emitEnder.cMun), safeText(emitEnder.UF), safeText(emitEnder.CEP)].filter(Boolean);
  const prestNome = safeText(emit.xNome);

  const valores = infNFSe.valores || {};
  const vBC = safeNum(valores.vBC);
  const aliqIssTop = safeNum(valores.pAliqAplic);
  const vISSQN = safeNum(valores.vISSQN);
  const vLiquido = safeNum(valores.vLiq);

  const dps = infNFSe.DPS || {};
  const infDPS = dps.infDPS || {};

  const dhEmi = safeText(infDPS.dhEmi);
  const serie = safeText(infDPS.serie);
  const nDPS = safeText(infDPS.nDPS);
  const dCompet = safeText(infDPS.dCompet);

  const prest = infDPS.prest || {};
  const prestCnpjRaw = safeText(prest.CNPJ) || '';
  const prestCnpj = prestCnpjRaw ? prestCnpjRaw.replace(/\D/g, '').padStart(14, '0') : null;
  const prestIM = safeText(prest.IM);

  const toma = infDPS.toma || {};
  const tomaCnpjRaw = safeText(toma.CNPJ) || '';
  const tomaCnpj = tomaCnpjRaw ? tomaCnpjRaw.replace(/\D/g, '').padStart(14, '0') : null;
  const tomaNome = safeText(toma.xNome);
  const tomaEnd = toma.end || {};
  const tomaEndNac = tomaEnd.endNac || {};
  const tomaParts = [safeText(tomaEnd.xLgr), safeText(tomaEnd.nro), safeText(tomaEnd.xBairro), safeText(tomaEndNac.cMun), safeText(tomaEndNac.CEP)].filter(Boolean);
  const tomaEndereco = tomaParts.length > 0 ? tomaParts.join(', ') : null;

  const serv = infDPS.serv || {};
  const cServ = serv.cServ || serv;
  const codTribNac = safeText(cServ.cTribNac);
  const codTribMun = safeText(cServ.cTribMun);
  const descricaoServico = safeText(cServ.xDescServ);
  const codNBS = safeText(cServ.cNBS);

  const valoresDPS = infDPS.valores || {};
  const vServPrest = valoresDPS.vServPrest || {};
  const vServico = safeNum(vServPrest.vServ);

  const trib = valoresDPS.trib || {};
  const tribMun = trib.tribMun || {};
  let aliqIss = safeNum(tribMun.pAliq) || aliqIssTop;

  const totTrib = trib.totTrib || {};
  const vTotTrib = totTrib.vTotTrib || totTrib;
  const vTribFed = safeNum(vTotTrib.vTotTribFed);
  const vTribEst = safeNum(vTotTrib.vTotTribEst);
  const vTribMun = safeNum(vTotTrib.vTotTribMun);

  return {
    chave_acesso: chaveAcesso,
    numero,
    serie,
    n_dps: nDPS,
    dh_emi: dhEmi,
    d_compet: dCompet,
    dh_proc: dhProc,
    prest_cnpj: prestCnpj,
    prest_nome: prestNome,
    prest_im: prestIM,
    prest_endereco: emitParts.length > 0 ? emitParts.join(', ') : null,
    toma_cnpj: tomaCnpj,
    toma_nome: tomaNome,
    toma_endereco: tomaEndereco,
    descricao_servico: descricaoServico,
    cod_trib_nac: codTribNac,
    cod_trib_mun: codTribMun,
    cod_nbs: codNBS,
    v_servico: vServico,
    v_bc: vBC,
    aliq_iss: aliqIss,
    v_issqn: vISSQN,
    v_liquido: vLiquido,
    v_trib_fed: vTribFed,
    v_trib_est: vTribEst,
    v_trib_mun: vTribMun,
    loc_emissao: locEmissao,
    loc_prestacao: locPrestacao,
  };
}

router.post('/nfse/import', authMiddleware, nfeUpload.array('files', 100), async (req, res) => {
  const tempFiles = [];

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  const sendEvent = (data) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const empresaId = req.body.empresa_id;
    if (!empresaId) {
      sendEvent({ type: 'error', message: 'empresa_id é obrigatório' });
      return res.end();
    }

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) {
      sendEvent({ type: 'error', message: 'Acesso negado' });
      return res.end();
    }

    const empresaResult = await pool.query('SELECT cnpj, cpf FROM empresas WHERE id = $1', [empresaId]);
    if (empresaResult.rows.length === 0) {
      sendEvent({ type: 'error', message: 'Empresa não encontrada' });
      return res.end();
    }
    const empresa = empresaResult.rows[0];
    const empresaCnpj = (empresa.cnpj || '').replace(/\D/g, '');
    const empresaCpf = (empresa.cpf || '').replace(/\D/g, '');

    sendEvent({ type: 'phase', phase: 'extracting', message: 'Extraindo arquivos XML...' });

    const xmlContents = [];
    const files = req.files || [];
    let extractedCount = 0;

    async function extractZipBuffer(zipBuffer, zipName) {
      const tmpZipPath = path.join(__dirname, '..', '..', 'uploads', 'tmp', `${uuidv4()}.zip`);
      fs.writeFileSync(tmpZipPath, zipBuffer);
      tempFiles.push(tmpZipPath);
      await extractZipFileNFSe(tmpZipPath, zipName);
    }

    async function extractZipFileNFSe(filePath, zipName) {
      const directory = await unzipper.Open.file(filePath);
      const allEntries = directory.files.filter(e => e.type === 'File');
      const xmlEntries = allEntries.filter(e => e.path.toLowerCase().endsWith('.xml'));
      const innerZipEntries = allEntries.filter(e => e.path.toLowerCase().endsWith('.zip'));

      if (xmlEntries.length > 0 || innerZipEntries.length > 0) {
        sendEvent({ type: 'phase', phase: 'extracting', message: `${zipName}: ${xmlEntries.length} XMLs, ${innerZipEntries.length} ZIPs internos` });
      }

      for (const entry of xmlEntries) {
        const buf = await entry.buffer();
        xmlContents.push({ content: buf.toString('utf-8'), filename: entry.path });
        extractedCount++;
        if (extractedCount % 200 === 0) {
          sendEvent({ type: 'extracting_progress', current: extractedCount, total: null, message: `${extractedCount} XMLs extraídos...` });
        }
      }

      for (const entry of innerZipEntries) {
        try {
          const buf = await entry.buffer();
          await extractZipBuffer(buf, entry.path);
        } catch (err) {
          console.error(`Error extracting inner zip ${entry.path}:`, err.message);
        }
      }
    }

    for (const file of files) {
      tempFiles.push(file.path);
      const ext = path.extname(file.originalname).toLowerCase();

      if (ext === '.zip') {
        await extractZipFileNFSe(file.path, file.originalname);
      } else if (ext === '.xml') {
        const content = fs.readFileSync(file.path, 'utf-8');
        xmlContents.push({ content, filename: file.originalname });
        extractedCount++;
      }
    }

    sendEvent({ type: 'extracting_progress', current: extractedCount, total: extractedCount, message: `${extractedCount} XMLs extraídos` });

    const totalXml = xmlContents.length;
    sendEvent({ type: 'phase', phase: 'importing', message: `Importando ${totalXml} notas de serviço...`, total: totalXml });

    let importados = 0;
    let duplicados = 0;
    let erros = 0;
    const detalhesErros = [];

    for (let i = 0; i < xmlContents.length; i++) {
      const { content, filename } = xmlContents[i];
      const client = await pool.connect();
      try {
        const parsed = parseNFSeXml(content);
        if (!parsed.chave_acesso) {
          erros++;
          detalhesErros.push({ filename, error: 'Chave de acesso não encontrada' });
          continue;
        }

        const existing = await client.query(
          'SELECT id FROM notas_servico WHERE empresa_id = $1 AND chave_acesso = $2',
          [empresaId, parsed.chave_acesso]
        );
        if (existing.rows.length > 0) {
          duplicados++;
          if ((i + 1) % 10 === 0 || i === xmlContents.length - 1) {
            sendEvent({ type: 'progress', current: i + 1, total: totalXml, importados, duplicados, erros });
          }
          continue;
        }

        const prestCnpjClean = (parsed.prest_cnpj || '').replace(/\D/g, '');
        const tomaCnpjClean = (parsed.toma_cnpj || '').replace(/\D/g, '');

        let classificacao = 'tomada';
        if (empresaCnpj && prestCnpjClean === empresaCnpj) {
          classificacao = 'prestada';
        } else if (empresaCnpj && tomaCnpjClean === empresaCnpj) {
          classificacao = 'tomada';
        }

        await client.query('BEGIN');

        let contatoId = null;
        try {
          if (classificacao === 'tomada' && prestCnpjClean) {
            const header = {
              emit_cnpj: parsed.prest_cnpj,
              emit_cpf: '',
              emit_x_nome: parsed.prest_nome || 'Prestador sem nome',
              emit_x_fant: null,
              emit_ie: null,
              emit_uf: null,
              emit_fone: null,
            };
            contatoId = await autoRegisterSupplierFromNFe(empresaId, header, client, empresaCnpj, empresaCpf);
          } else if (classificacao === 'prestada' && tomaCnpjClean) {
            const cpfCnpj = tomaCnpjClean;
            const existingContato = await client.query(
              `SELECT id FROM contatos WHERE empresa_id = $1 AND REGEXP_REPLACE(cpf_cnpj, '[^0-9]', '', 'g') = $2 LIMIT 1`,
              [empresaId, cpfCnpj]
            );
            if (existingContato.rows.length > 0) {
              contatoId = existingContato.rows[0].id;
            } else {
              const nome = parsed.toma_nome || 'Tomador sem nome';
              const formattedCnpj = cpfCnpj.padStart(14, '0').replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
              const now = new Date().toISOString();
              const { rows: insertedC } = await client.query(
                `INSERT INTO contatos (id, empresa_id, nome, cpf_cnpj, tipo, is_fornecedor, is_cliente, created_at, updated_at)
                 VALUES ($1, $2, $3, $4, 'juridica', false, true, $5, $6)
                 ON CONFLICT (empresa_id, cpf_cnpj) WHERE cpf_cnpj IS NOT NULL AND cpf_cnpj != '' DO UPDATE SET updated_at = NOW()
                 RETURNING id`,
                [uuidv4(), empresaId, nome, formattedCnpj, now, now]
              );
              contatoId = insertedC[0].id;
            }
          }
        } catch (regErr) {
          console.error('NFS-e auto-register contact error:', regErr.message);
        }

        const notaId = uuidv4();
        const notaData = {
          id: notaId,
          empresa_id: empresaId,
          classificacao,
          contato_id: contatoId,
          xml_original: content,
          ...parsed,
        };

        const nKeys = sanitizeKeys('notas_servico', Object.keys(notaData));
        const nPlaceholders = nKeys.map((_, j) => `$${j + 1}`);
        const nVals = nKeys.map(k => toDbValue(notaData[k]));
        await client.query(
          `INSERT INTO notas_servico (${nKeys.map(k => `"${k}"`).join(', ')}) VALUES (${nPlaceholders.join(', ')})`,
          nVals
        );

        await client.query('COMMIT');
        importados++;
      } catch (err) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        erros++;
        detalhesErros.push({ filename, error: err.message });
        console.error(`NFS-e import error (${filename}):`, err.message);
      } finally {
        client.release();
      }

      if ((i + 1) % 10 === 0 || i === xmlContents.length - 1) {
        sendEvent({ type: 'progress', current: i + 1, total: totalXml, importados, duplicados, erros });
      }
    }

    sendEvent({ type: 'done', importados, duplicados, erros, detalhes_erros: detalhesErros });
  } catch (err) {
    console.error('NFS-e import general error:', err);
    sendEvent({ type: 'error', message: err.message });
  } finally {
    for (const f of tempFiles) {
      try { fs.unlinkSync(f); } catch (_) {}
    }
    res.end();
  }
});

router.get('/functions/getNotasServico', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, classificacao, mes, ano, search, page = '1', limit = '50' } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id é obrigatório' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const conditions = ['ns.empresa_id = $1'];
    const values = [empresa_id];
    let idx = 2;

    if (classificacao) {
      conditions.push(`ns.classificacao = $${idx}`);
      values.push(classificacao);
      idx++;
    }

    if (ano) {
      const yr = parseInt(ano, 10);
      if (mes && parseInt(mes, 10) > 0) {
        const mo = parseInt(mes, 10);
        conditions.push(`(ns.dh_emi AT TIME ZONE 'America/Sao_Paulo') >= $${idx} AND (ns.dh_emi AT TIME ZONE 'America/Sao_Paulo') < $${idx + 1}`);
        values.push(`${yr}-${String(mo).padStart(2, '0')}-01`);
        const nextMo = mo === 12 ? 1 : mo + 1;
        const nextYr = mo === 12 ? yr + 1 : yr;
        values.push(`${nextYr}-${String(nextMo).padStart(2, '0')}-01`);
        idx += 2;
      } else {
        conditions.push(`(ns.dh_emi AT TIME ZONE 'America/Sao_Paulo') >= $${idx} AND (ns.dh_emi AT TIME ZONE 'America/Sao_Paulo') < $${idx + 1}`);
        values.push(`${yr}-01-01`);
        values.push(`${yr + 1}-01-01`);
        idx += 2;
      }
    }

    if (search) {
      conditions.push(`(ns.prest_nome ILIKE $${idx} OR ns.toma_nome ILIKE $${idx} OR ns.numero ILIKE $${idx} OR ns.chave_acesso ILIKE $${idx} OR ns.descricao_servico ILIKE $${idx})`);
      values.push(`%${search}%`);
      idx++;
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (pageNum - 1) * limitNum;

    const [kpiResult, dataResult] = await Promise.all([
      pool.query(`
        SELECT 
          COUNT(*)::int AS total,
          COALESCE(SUM(ns.v_servico), 0) AS valor_total,
          COALESCE(SUM(ns.v_issqn), 0) AS iss_total,
          COUNT(*) FILTER (WHERE ns.cancelado = true)::int AS cancelados
        FROM notas_servico ns
        ${whereClause}
      `, values),
      pool.query(`
        SELECT ns.*,
          cat.nome AS categoria_nome,
          cont.nome AS contato_nome
        FROM notas_servico ns
        LEFT JOIN categorias cat ON cat.id = ns.categoria_id
        LEFT JOIN contatos cont ON cont.id = ns.contato_id
        ${whereClause}
        ORDER BY ns.dh_emi DESC
        LIMIT ${limitNum} OFFSET ${offset}
      `, values)
    ]);

    const kpi = kpiResult.rows[0] || {};
    res.json({
      data: dataResult.rows,
      kpis: {
        total: kpi.total || 0,
        valorTotal: Number(kpi.valor_total || 0),
        issTotal: Number(kpi.iss_total || 0),
        cancelados: kpi.cancelados || 0,
      },
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: kpi.total || 0,
        totalPages: Math.ceil((kpi.total || 0) / limitNum),
      },
    });
  } catch (err) {
    console.error('GET NFS-e list error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.patch('/nfse/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const nota = await pool.query('SELECT empresa_id FROM notas_servico WHERE id = $1', [id]);
    if (nota.rows.length === 0) return res.status(404).json({ error: 'Nota de serviço não encontrada' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(nota.rows[0].empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const { categoria_id, contato_id, cancelado } = req.body;
    const setClauses = [];
    const vals = [];
    let pIdx = 1;

    if (categoria_id !== undefined) {
      setClauses.push(`categoria_id = $${pIdx}`);
      vals.push(categoria_id || null);
      pIdx++;
    }
    if (contato_id !== undefined) {
      setClauses.push(`contato_id = $${pIdx}`);
      vals.push(contato_id || null);
      pIdx++;
    }
    if (cancelado !== undefined) {
      setClauses.push(`cancelado = $${pIdx}`);
      vals.push(!!cancelado);
      pIdx++;
    }

    if (setClauses.length === 0) return res.status(400).json({ error: 'Nenhum campo para atualizar' });

    setClauses.push(`updated_at = NOW()`);
    vals.push(id);

    await pool.query(
      `UPDATE notas_servico SET ${setClauses.join(', ')} WHERE id = $${pIdx}`,
      vals
    );

    const updated = await pool.query('SELECT * FROM notas_servico WHERE id = $1', [id]);
    res.json(updated.rows[0]);
  } catch (err) {
    console.error('PATCH NFS-e error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.delete('/nfse/cancelados/bulk', authMiddleware, async (req, res) => {
  try {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id é obrigatório' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const result = await pool.query(
      'DELETE FROM notas_servico WHERE empresa_id = $1 AND cancelado = true RETURNING id',
      [empresa_id]
    );
    res.json({ removidos: result.rowCount });
  } catch (err) {
    console.error('DELETE NFS-e cancelados error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.delete('/nfse/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const nota = await pool.query('SELECT empresa_id FROM notas_servico WHERE id = $1', [id]);
    if (nota.rows.length === 0) return res.status(404).json({ error: 'Nota de serviço não encontrada' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(nota.rows[0].empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    await pool.query('DELETE FROM notas_servico WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE NFS-e error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

export default router;
