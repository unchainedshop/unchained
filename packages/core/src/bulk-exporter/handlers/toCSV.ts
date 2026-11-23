const startsLikeAFormula = (value: string) => /^[=+\-@\t\r]/.test(value) && Number.isNaN(Number(value));

const toCSV = (headers: string[], rows: Record<string, any>[]) => {
  const escape = (v: any) => {
    const value = String(v ?? '');
    return `"${(startsLikeAFormula(value) ? `'${value}` : value).replace(/"/g, '""')}"`;
  };

  return [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n');
};

export default toCSV;
