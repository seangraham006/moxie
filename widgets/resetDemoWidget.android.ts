import MoxieDemoWidget from './MoxieDemoWidget';

export function resetDemoWidget() {
  MoxieDemoWidget.updateSnapshot({ count: 0 });
}
