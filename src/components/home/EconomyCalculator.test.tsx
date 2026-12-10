import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EconomyCalculator } from './EconomyCalculator';
import { resetAnalyticsEventStateForTests } from "@/lib/analytics-events";
import type { CalculoResult } from "@/hooks/useEconomyCalculator";

const calcular = vi.hoisted(() => vi.fn<() => CalculoResult | null>(() => null));

vi.mock('@/hooks/useEconomyCalculator', () => ({
  useEconomyCalculator: () => ({
    config: { cipDefault: 25, tarifaFallback: 0.79 },
    concessionarias: [
      { id: '1', nome: 'CEMIG', uf: 'MG', tarifa: 0.86 },
      { id: '2', nome: 'Energisa MG', uf: 'MG', tarifa: 0.95 },
    ],
    loading: false,
    calcular,
    getWhatsAppLink: () => '#',
  }),
}));

beforeEach(() => {
  resetAnalyticsEventStateForTests();
  vi.clearAllMocks();
});

it('usa CIP, instalação e distribuidora selecionadas no cálculo', () => {
  render(<EconomyCalculator />);
  fireEvent.change(screen.getByLabelText('Quanto você paga de luz por mês?'), { target: { value: '50000' } });
  expect(calcular).toHaveBeenLastCalledWith(500, 20, undefined, 'Bifásico', 0.86);

  fireEvent.change(screen.getByLabelText('Iluminação pública (R$)'), { target: { value: '30' } });
  fireEvent.change(screen.getByLabelText('Tipo de instalação'), { target: { value: 'Trifásico' } });
  fireEvent.change(screen.getByLabelText('Distribuidora'), { target: { value: 'Energisa MG' } });
  expect(calcular).toHaveBeenLastCalledWith(500, 20, 30, 'Trifásico', 0.95);
});

it('aceita CIP brasileira e impede simulação com valor inválido', () => {
  render(<EconomyCalculator />);
  fireEvent.change(screen.getByLabelText('Quanto você paga de luz por mês?'), { target: { value: '200000' } });
  fireEvent.change(screen.getByLabelText('Iluminação pública (R$)'), { target: { value: '1.234,50' } });
  expect(calcular).toHaveBeenLastCalledWith(2000, 20, 1234.5, 'Bifásico', 0.86);

  calcular.mockClear();
  fireEvent.change(screen.getByLabelText('Iluminação pública (R$)'), { target: { value: '1,2,3' } });
  expect(screen.getByText('Informe um valor válido para iluminação pública.')).toBeInTheDocument();
  expect(calcular).not.toHaveBeenCalled();
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(window, "gtag");
  calcular.mockReturnValue(null);
});

it("registra apenas resultados estáveis e uma vez por faixa", () => {
  vi.useFakeTimers();
  const gtag = vi.fn();
  Object.defineProperty(window, "gtag", { configurable: true, value: gtag });
  calcular.mockReturnValue({
    disponibilidadeKwh: 50,
    disponibilidadeValor: 43,
    pisCofinsValor: 10,
    planoUnlockBloqueado: false,
    tarifaUtilizada: 0.86,
    economiaMensal: 80,
    economiaPercentual: 16,
    valorAtual: 500,
    valorComCoesa: 420,
    economiaAnual: 960,
    fidelidadeAnos: 1,
    economiaAcumulada: 960,
    consumoEstimado: 550,
    tipoInstalacao: "Bifásico",
  });

  const { unmount } = render(<EconomyCalculator />);
  const value = screen.getByLabelText("Quanto você paga de luz por mês?");
  const typeValue = (input: string) => fireEvent.change(value, { target: { value: input } });
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  const completeCalls = () => gtag.mock.calls.filter(([, name]) => name === "simulation_complete");

  typeValue("450");
  advance(1500);
  expect(completeCalls()).toEqual([]);

  typeValue("45000");
  advance(1000);
  typeValue("50001");
  expect(screen.getByText("Economia mensal estimada")).toBeInTheDocument();
  advance(1499);
  expect(completeCalls()).toEqual([]);
  advance(1);

  typeValue("60000");
  advance(1500);
  typeValue("150001");
  advance(1500);
  typeValue("250001");
  typeValue("");
  advance(1500);
  typeValue("250001");
  unmount();
  advance(1500);

  const params = { uf: "MG", page_location: location.origin + location.pathname };
  expect(completeCalls()).toEqual([
    ["event", "simulation_complete", { ...params, valor_conta_faixa: "500_1000" }],
    ["event", "simulation_complete", { ...params, valor_conta_faixa: "1500_2500" }],
  ]);
  expect(gtag.mock.calls.filter(([, name]) => name === "simulation_start")).toEqual([
    ["event", "simulation_start", { source: "economy_calculator", page_location: params.page_location }],
  ]);
});
