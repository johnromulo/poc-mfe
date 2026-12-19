// Formatação de moeda para os componentes (apresentação, não regra de negócio).
export function brl(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
