// css-select and cheerio-select still use the domhandler exports removed in domutils 4.
export * from 'domutils-v4';
export { isTag, isCDATA, isText, isComment, isDocument, hasChildren } from 'domhandler';
