export default function slugify(text: string): string {
  return text
    .toString()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '') // Drop the accents NFKD splits off, so ü becomes u
    .toLowerCase()
    .replace(/\s+/g, '-') // Replace spaces with -
    .replace(/[^\w-]+/g, '') // Remove all non-word chars
    .replace(/--+/g, '-') // Replace multiple - with single -
    .replace(/^-+/, '') // Trim - from start of text
    .replace(/-+$/, ''); // Trim - from end of text
}
