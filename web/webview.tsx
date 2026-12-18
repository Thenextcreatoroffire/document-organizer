import { Component, createRef, type CSSProperties } from 'react';

/**
 * Замена react-native-webview для браузера: та же страница в невидимом iframe.
 * Страница из srcdoc живёт на том же адресе, поэтому ей можно передавать файлы напрямую.
 */
type Props = {
  source: { html: string };
  onMessage?: (e: { nativeEvent: { data: string } }) => void;
  style?: object;
  [key: string]: unknown;
};

export class WebView<_T = object> extends Component<Props> {
  private frame = createRef<HTMLIFrameElement>();
  private onWindowMessage = (e: MessageEvent) => {
    if (e.source === this.frame.current?.contentWindow && e.data && typeof e.data.__webview === 'string') {
      this.props.onMessage?.({ nativeEvent: { data: e.data.__webview } });
    }
  };
  componentDidMount() { window.addEventListener('message', this.onWindowMessage); }
  componentWillUnmount() { window.removeEventListener('message', this.onWindowMessage); }
  injectJavaScript = (js: string) => {
    const w = this.frame.current?.contentWindow as (Window & { eval(code: string): unknown }) | null | undefined;
    w?.eval(js);
  };
  render() {
    const bridge = '<script>window.ReactNativeWebView={postMessage:function(s){parent.postMessage({__webview:s},"*")}}</script>';
    const html = this.props.source.html.includes('<head>') ? this.props.source.html.replace('<head>', `<head>${bridge}`) : bridge + this.props.source.html;
    const style: CSSProperties = { border: 0, width: '100%', height: '100%', flex: 1, display: 'block' };
    return <iframe ref={this.frame} title="Просмотр файла" style={style} srcDoc={html} />;
  }
}

export default WebView;
