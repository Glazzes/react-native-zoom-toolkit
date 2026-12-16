import React from 'react';
import { View } from 'react-native';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import {
  State,
  type LongPressGesture,
  type PanGesture,
  type PinchGesture,
  type TapGesture,
} from 'react-native-gesture-handler';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Gallery } from '../../index';
import type { Size, Vector } from '../../commons/types';
import type {
  GalleryProps,
  GalleryRefType,
} from '../../components/gallery/types';

type GalleryPropsWithRef = GalleryProps<number> & {
  ref?: React.ForwardedRef<GalleryRefType>;
};

describe('Gallery Gesture Tests', () => {
  beforeAll(() => {
    jest.useFakeTimers({ advanceTimers: true });
  });

  const renderGallery = (
    props: Omit<GalleryPropsWithRef, 'data' | 'renderItem'>
  ) => {
    const rootResolution: Size<number> = { width: 100, height: 600 };
    const childResolution: Size<number> = { width: 100, height: 100 };
    const data: number[] = [1, 2];
    render(
      <Gallery
        {...props}
        data={data}
        renderItem={() => {
          return <View style={{ ...childResolution }} />;
        }}
      />
    );

    fireEvent(screen.getByTestId('root'), 'layout', {
      nativeEvent: { layout: { ...rootResolution } },
    });
    for (let i = 0; i < data.length; i++) {
      fireEvent(screen.getByTestId(`child-${i}`), 'layout', {
        nativeEvent: { layout: { ...childResolution } },
      });
    }
    jest.runAllTimers();
  };

  it('should trigger gesture callbacks', () => {
    const onPanStart = jest.fn();
    const onPanEnd = jest.fn();
    const onLongPress = jest.fn();
    const onGestureEnd = jest.fn();

    renderGallery({ onPanStart, onPanEnd, onLongPress, onGestureEnd });

    fireGestureHandler<PanGesture>(getByGestureTestId('pan'));
    fireGestureHandler<TapGesture>(getByGestureTestId('tap'));
    fireGestureHandler<LongPressGesture>(getByGestureTestId('longPress'));

    jest.runAllTimers();

    expect(onPanStart).toHaveReturnedTimes(1);
    expect(onPanEnd).toHaveReturnedTimes(1);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(onGestureEnd).toHaveReturnedTimes(1);
  });

  type TapData = {
    title: string;
    coordinates: Vector<number>;
    timesCalled: number;
  };

  it.each<TapData>([
    {
      title: 'should trigger tap gesture when in bounds',
      coordinates: { x: 50, y: 50 },
      timesCalled: 1,
    },
    {
      title: 'should not trigger tap gesture when in tapOnEdgeItem bounds',
      coordinates: { x: 80, y: 50 },
      timesCalled: 0,
    },
  ])('$title', ({ coordinates, timesCalled }) => {
    const onTap = jest.fn();
    renderGallery({ onTap });

    fireGestureHandler<TapGesture>(getByGestureTestId('tap'), [
      { state: State.ACTIVE, ...coordinates },
    ]);
    jest.runAllTimers();

    expect(onTap).toHaveReturnedTimes(timesCalled);
  });

  type ZoomData = {
    title: string;
    enabled: boolean;
    timesCalled: number;
    expectedScale: number;
  };

  it.each<ZoomData>([
    {
      title: 'should trigger zoom when enabled',
      enabled: true,
      timesCalled: 1,
      expectedScale: 6,
    },
    {
      title: 'should not trigger zoom when disabled',
      enabled: false,
      timesCalled: 0,
      expectedScale: 1,
    },
  ])('$title', ({ enabled, timesCalled, expectedScale }) => {
    const ref = React.createRef<GalleryRefType>();
    const onPinchStart = jest.fn();
    const onPinchEnd = jest.fn();
    const onGestureEnd = jest.fn();

    renderGallery({
      ref,
      onPinchStart,
      onPinchEnd,
      onGestureEnd,
      zoomEnabled: enabled,
    });

    act(() => {
      fireGestureHandler<PinchGesture>(getByGestureTestId('pinch'), [
        { state: State.ACTIVE, scale: 2 },
      ]);
      fireGestureHandler<TapGesture>(getByGestureTestId('doubleTap'));
      jest.runAllTimers();
    });

    expect(onPinchStart).toHaveBeenCalledTimes(timesCalled);
    expect(onPinchEnd).toHaveBeenCalledTimes(timesCalled);
    expect(onGestureEnd).toHaveBeenCalledTimes(timesCalled * 2);
    expect(ref.current?.getState().scale).toBe(expectedScale);
  });

  type SetIndexData = {
    title: string;
    animate?: boolean | { duration: number };
    scrolls: boolean;
  };

  it.each<SetIndexData>([
    { title: 'should jump to the item by default', scrolls: false },
    {
      title: 'should scroll to the item when animate is true',
      animate: true,
      scrolls: true,
    },
    {
      title: 'should scroll to the item with a timing config',
      animate: { duration: 100 },
      scrolls: true,
    },
  ])('$title', ({ animate, scrolls }) => {
    const ref = React.createRef<GalleryRefType>();
    const onScroll = jest.fn();
    const onIndexChange = jest.fn();
    renderGallery({ ref, onScroll, onIndexChange });
    onScroll.mockClear();

    act(() => {
      ref.current?.setIndex(1, animate);
      jest.runAllTimers();
    });

    const positions = onScroll.mock.calls.map(([scroll]) => scroll as number);
    expect(positions.at(-1)).toBe(100);
    expect(positions.some((value) => value > 0 && value < 100)).toBe(scrolls);
    expect(onIndexChange).toHaveBeenLastCalledWith(1);
  });
});
