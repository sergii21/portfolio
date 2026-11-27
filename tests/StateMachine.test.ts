import { describe, expect, it, vi } from 'vitest';
import { StateMachine } from '../src/game/StateMachine';

type Light = 'red' | 'green' | 'amber';

function trafficLight(): StateMachine<Light> {
  return new StateMachine<Light>('red', { red: ['green'], green: ['amber'], amber: ['red'] });
}

describe('StateMachine', () => {
  it('follows allowed transitions and notifies listeners', () => {
    const machine = trafficLight();
    const listener = vi.fn();
    machine.onChange(listener);
    machine.transition('green');
    expect(machine.state).toBe('green');
    expect(listener).toHaveBeenCalledWith('green', 'red');
  });

  it('rejects transitions that are not in the table', () => {
    const machine = trafficLight();
    expect(machine.can('amber')).toBe(false);
    expect(() => machine.transition('amber')).toThrow('Illegal transition: red -> amber');
    expect(machine.state).toBe('red');
  });

  it('stops notifying after unsubscribe', () => {
    const machine = trafficLight();
    const listener = vi.fn();
    const off = machine.onChange(listener);
    off();
    machine.transition('green');
    expect(listener).not.toHaveBeenCalled();
  });
});
