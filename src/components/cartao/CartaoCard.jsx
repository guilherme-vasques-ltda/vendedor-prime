import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MoreVertical, Pencil, Trash2, CreditCard } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { BANDEIRA_LABELS, BANDEIRA_COLORS, formatCurrencyBRL } from '@/utils/cartaoConstants';

export default function CartaoCard({ cartao, limiteUsado, onEdit, onDelete }) {
  const limiteDisponivel = (cartao.limite_total || 0) - limiteUsado;
  const percentUsado = cartao.limite_total > 0 ? (limiteUsado / cartao.limite_total) * 100 : 0;
  const barColor = percentUsado > 80 ? 'bg-red-500' : percentUsado > 50 ? 'bg-yellow-500' : 'bg-emerald-500';

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardContent className="p-6">
        <div className="flex justify-between items-start mb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-slate-800 rounded-xl">
              <CreditCard className="w-7 h-7 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-lg">{cartao.nome}</h3>
              <Badge className={BANDEIRA_COLORS[cartao.bandeira] || BANDEIRA_COLORS.outro}>
                {BANDEIRA_LABELS[cartao.bandeira] || cartao.bandeira}
              </Badge>
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400">
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onEdit}><Pencil className="w-4 h-4 mr-2" /> Editar</DropdownMenuItem>
              <DropdownMenuItem className="text-red-600" onClick={onDelete}><Trash2 className="w-4 h-4 mr-2" /> Excluir</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="space-y-3 mt-4">
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Limite Usado</span>
            <span className="font-medium text-slate-700">{formatCurrencyBRL(limiteUsado)}</span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${Math.min(percentUsado, 100)}%` }} />
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Disponível</span>
            <span className={`font-bold ${limiteDisponivel < 0 ? 'text-red-600' : 'text-emerald-600'}`}>{formatCurrencyBRL(limiteDisponivel)}</span>
          </div>
          <div className="flex justify-between text-xs text-slate-400 pt-1">
            <span>Fecha dia {cartao.dia_fechamento}</span>
            <span>Vence dia {cartao.dia_vencimento}</span>
          </div>
        </div>

        <Link to={createPageUrl('CartaoDetalhes') + '?id=' + cartao.id}>
          <Button variant="outline" className="w-full mt-4 text-brand border-brand/20 hover:bg-brand/5">
            Ver Faturas
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}