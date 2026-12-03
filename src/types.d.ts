/** Từ package.json (vite.config.ts → define). */
declare const __APP_VERSION__: string;
declare const __APP_AUTHOR__: { name: string; email: string };

declare module 'mammoth/mammoth.browser.js' {
  interface Message {
    type: 'warning' | 'error';
    message: string;
  }
  interface Result {
    value: string;
    messages: Message[];
  }
  const mammoth: {
    convertToHtml(input: { arrayBuffer: ArrayBuffer }, options?: { styleMap?: string[] }): Promise<Result>;
  };
  export default mammoth;
}
