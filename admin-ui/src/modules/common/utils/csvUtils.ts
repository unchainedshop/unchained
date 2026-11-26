import Papa from 'papaparse';

export type CSVRow = Record<string, any>;

export const downloadCSV = (csvContent: string, filename: string) => {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');

  if (link.download !== undefined) {
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
};

export const parseCSVFile = async (file: File) =>
  Papa.parse<CSVRow>(await file.text(), {
    header: true,
    skipEmptyLines: true,
    transform: (value) =>
      /^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value,
  }).data;
