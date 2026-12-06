import React, { useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel, SelectSeparator } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Calendar as CalendarIcon } from 'lucide-react';
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';

export default function DashboardFilter({ onFilterChange }) {
  const [period, setPeriod] = useState('this_month');
  const [dateRange, setDateRange] = useState({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });

  // Generate last 5 years + next year
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 7 }, (_, i) => currentYear - 5 + i).reverse();

  const handlePeriodChange = (value) => {
    setPeriod(value);
    const today = new Date();
    
    let range = { from: today, to: today };

    if (value.startsWith('year_')) {
      const year = parseInt(value.split('_')[1]);
      const date = new Date(year, 0, 1);
      range = { from: startOfYear(date), to: endOfYear(date) };
    } else {
      switch (value) {
        case 'today':
          range = { from: startOfDay(today), to: endOfDay(today) };
          break;
        case 'this_week':
          range = { from: startOfWeek(today, { locale: ptBR }), to: endOfWeek(today, { locale: ptBR }) };
          break;
        case 'this_month':
          range = { from: startOfMonth(today), to: endOfMonth(today) };
          break;
        case 'this_year':
          range = { from: startOfYear(today), to: endOfYear(today) };
          break;
        case 'custom':
          // Keep existing or default to this month if selecting custom for first time
          return; 
      }
    }
    
    setDateRange(range);
    if (value !== 'custom') {
      onFilterChange(range);
    }
  };

  const handleRangeSelect = (range) => {
    setDateRange(range);
    if (range?.from && range?.to) {
      onFilterChange(range);
    }
  };

  return (
    <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center bg-white p-2 rounded-lg border border-slate-200 shadow-sm">
      <Select value={period} onValueChange={handlePeriodChange}>
        <SelectTrigger className="w-[180px] border-none shadow-none focus:ring-0 font-medium">
          <SelectValue placeholder="Selecione o período" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Períodos</SelectLabel>
            <SelectItem value="today">Hoje</SelectItem>
            <SelectItem value="this_week">Esta Semana</SelectItem>
            <SelectItem value="this_month">Este Mês</SelectItem>
            <SelectItem value="this_year">Este Ano</SelectItem>
            <SelectItem value="custom">Personalizado</SelectItem>
          </SelectGroup>
          <SelectSeparator />
          <SelectGroup>
            <SelectLabel>Anos</SelectLabel>
            {years.map(year => (
              <SelectItem key={year} value={`year_${year}`}>{year}</SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>

      {period === 'custom' && (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={cn(
                "justify-start text-left font-normal border-slate-200",
                !dateRange && "text-muted-foreground"
              )}
            >
              <CalendarIcon className="mr-2 h-4 w-4" />
              {dateRange?.from ? (
                dateRange.to ? (
                  <>
                    {format(dateRange.from, "dd/MM/yyyy", { locale: ptBR })} -{" "}
                    {format(dateRange.to, "dd/MM/yyyy", { locale: ptBR })}
                  </>
                ) : (
                  format(dateRange.from, "dd/MM/yyyy", { locale: ptBR })
                )
              ) : (
                <span>Selecione datas</span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              initialFocus
              mode="range"
              defaultMonth={dateRange?.from}
              selected={dateRange}
              onSelect={handleRangeSelect}
              numberOfMonths={2}
              locale={ptBR}
            />
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}