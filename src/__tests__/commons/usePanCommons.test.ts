import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { SharedValue } from 'react-native-reanimated';

const mockScheduleOnRN = jest.fn(
  (fn: (...args: unknown[]) => unknown, ...args: unknown[]) => fn(...args)
);

jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => unknown, ...args: unknown[]) =>
    mockScheduleOnRN(fn, ...args),
}));

jest.mock('react-native-reanimated', () => ({
  cancelAnimation: jest.fn(),
  clamp: (val: number, min: number, max: number) =>
    Math.min(Math.max(val, min), max),
  useSharedValue: <T>(initial: T) => ({ value: initial }),
  withDecay: jest.fn((_config, cb?: (finished: boolean) => void) => {
    cb?.(true);
    return 0;
  }),
  withTiming: jest.fn(
    (toValue: number, _config, cb?: (finished: boolean) => void) => {
      cb?.(true);
      return toValue;
    }
  ),
}));

import { usePanCommons } from '../../commons/hooks/usePanCommons';
import type { PanGestureEvent } from '../../commons/types';

function sharedValue<T>(initial: T): SharedValue<T> {
  return { value: initial } as unknown as SharedValue<T>;
}

function createPanOptions(
  userCallbacks: Parameters<typeof usePanCommons>[0]['userCallbacks']
) {
  return {
    container: { width: sharedValue(200), height: sharedValue(200) },
    translate: { x: sharedValue(0), y: sharedValue(0) },
    offset: { x: sharedValue(0), y: sharedValue(0) },
    panMode: 'clamp' as const,
    decay: false,
    boundFn: () => {
      'worklet';
      return { x: 0, y: 0 };
    },
    userCallbacks,
  };
}

/**
 * Wraps a plain JS callback to mirror Reanimated 4 / Worklets behavior on the
 * UI runtime: a direct call throws, while scheduleOnRN executes the target.
 */
function asRemoteFunction<T extends (...args: never[]) => unknown>(_fn: T): T {
  const remote = ((..._args: unknown[]) => {
    throw new Error(
      '[Worklets] Tried to synchronously call a Remote Function.'
    );
  }) as unknown as T;

  return remote;
}

describe('usePanCommons', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockScheduleOnRN.mockImplementation((fn, ...args) => fn(...args));
  });

  it('schedules plain JS onSwipe callback via scheduleOnRN', () => {
    const jsOnSwipe = jest.fn();
    mockScheduleOnRN.mockImplementation((fn, ...args) => {
      if (fn === remoteOnSwipe) {
        return jsOnSwipe(...args);
      }
      return fn(...args);
    });
    const remoteOnSwipe = asRemoteFunction(jsOnSwipe);

    const { onPanStart, onPanEnd } = usePanCommons(
      createPanOptions({ onSwipe: remoteOnSwipe })
    );

    const startEvent = {
      absoluteX: 100,
      absoluteY: 100,
    } as PanGestureEvent;

    const endEvent = {
      absoluteX: 100,
      absoluteY: 160,
      velocityX: 0,
      velocityY: 800,
    } as PanGestureEvent;

    onPanStart(startEvent);
    onPanEnd(endEvent);

    expect(mockScheduleOnRN).toHaveBeenCalledWith(
      remoteOnSwipe,
      'down',
      endEvent
    );
    expect(jsOnSwipe).toHaveBeenCalledWith('down', endEvent);
  });

  it('schedules plain JS onOverPanning callback via scheduleOnRN', () => {
    const jsOnOverPanning = jest.fn();
    mockScheduleOnRN.mockImplementation((fn, ...args) => {
      if (fn === remoteOnOverPanning) {
        return jsOnOverPanning(...args);
      }
      return fn(...args);
    });
    const remoteOnOverPanning = asRemoteFunction(jsOnOverPanning);

    const { onPanChange } = usePanCommons(
      createPanOptions({ onOverPanning: remoteOnOverPanning })
    );

    onPanChange({
      translationX: 50,
      translationY: -20,
      changeX: 50,
      changeY: -20,
    } as Parameters<typeof onPanChange>[0]);

    expect(mockScheduleOnRN).toHaveBeenCalledWith(remoteOnOverPanning, 50, -20);
    expect(jsOnOverPanning).toHaveBeenCalledWith(50, -20);
  });

  it('calls worklet onOverPanning callback directly without scheduleOnRN', () => {
    const called: Array<[number, number]> = [];
    const onOverPanning = (x: number, y: number) => {
      'worklet';
      called.push([x, y]);
    };

    const { onPanChange } = usePanCommons(createPanOptions({ onOverPanning }));

    onPanChange({
      translationX: 30,
      translationY: 0,
      changeX: 30,
      changeY: 0,
    } as Parameters<typeof onPanChange>[0]);

    expect(mockScheduleOnRN).not.toHaveBeenCalled();
    expect(called).toEqual([[30, 0]]);
  });
});
