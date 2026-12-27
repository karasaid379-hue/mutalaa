// babel.config.js turns an imported .txt file into its text.
declare module '*.txt' {
  const text: string;
  export default text;
}
