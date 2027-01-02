import { render, screen } from '@testing-library/react-native';
import { PixelRatio, Platform, StyleSheet } from 'react-native';

import { BarText, Text } from './Text';

const lineHeight = (words: string) =>
  StyleSheet.flatten(screen.getByText(words).props.style).lineHeight;
afterEach(() => jest.restoreAllMocks());

test('large words keep a line height that fits them on Android', async () => {
  const showAt = async (scale: number) => {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(scale);
    await render(
      <>
        <Text kind="label">On the page</Text>
        <Text kind="heading">A heading</Text>
        <Text kind="label" maxFontSizeMultiplier={1.3} style={{ lineHeight: 17 }}>
          In a small box
        </Text>
        <BarText>
          <Text kind="label">In a bar</Text>
        </BarText>
      </>,
    );
    const heights = ['On the page', 'A heading', 'In a small box', 'In a bar'].map(lineHeight);
    await screen.unmount();
    return heights;
  };
  expect(await showAt(2)).toEqual([20, 27, 17, 20]);
  jest.replaceProperty(Platform, 'OS', 'android');
  expect(await showAt(1)).toEqual([20, 27, 17, 20]);
  expect(await showAt(2)).toEqual([20, undefined, undefined, undefined]);
});
