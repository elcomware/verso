declare module '*.jpg?inline' {
  const url: string
  export default url
}

declare module '*.srt?raw' { const text:string; export default text }
