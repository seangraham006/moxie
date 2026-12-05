import { Button, Column, Text } from '@expo/ui/jetpack-compose';
import { createWidget } from 'expo-widgets';

type DemoProps = { count: number };

function MoxieDemoWidget(props: DemoProps) {
  'widget';
  return (
    <Column>
      <Text>Moxie widget demo</Text>
      <Text>Demo taps: {props.count}</Text>
      <Button onClick={() => ({ count: props.count + 1 })}>
        <Text>Tap</Text>
      </Button>
    </Column>
  );
}

export default createWidget('MoxieDemoWidget', MoxieDemoWidget, { count: 0 });
