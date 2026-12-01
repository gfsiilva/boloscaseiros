// Texto do selo de prazo. Vem sempre do banco (horas e dias), nunca fixo.
export function textoDoSelo(horas: number, leadDays: number | null): string | null {
  if (leadDays !== null) {
    if (horas % 24 === 0) {
      const dias = horas / 24
      return dias === 1
        ? 'Peça com 1 dia de antecedência'
        : `Peça com ${dias} dias de antecedência`
    }
    return `Peça com ${horas} horas de antecedência`
  }
  if (horas < 24) {
    return horas === 1 ? 'Pronto em até 1 hora' : `Pronto em até ${horas} horas`
  }
  return null
}