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
