import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GuestIntentActions } from './GuestIntentActions.jsx';

describe('GuestIntentActions', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('writes tutor-intent and opens the auth dialog for a guest', () => {
    render(<GuestIntentActions tutorId="15" slotId="9" />);

    fireEvent.click(screen.getByRole('button', { name: 'Записаться' }));

    expect(JSON.parse(sessionStorage.getItem('tutor-intent'))).toEqual({
      type: 'booking',
      tutorId: 15,
      slotId: 9,
    });
    expect(screen.getByRole('dialog', { name: 'Вход' })).toBeInTheDocument();
  });

  it('stores review and chat intents for a guest', () => {
    render(<GuestIntentActions tutorId={4} />);

    fireEvent.click(screen.getByRole('button', { name: 'Оставить отзыв' }));
    expect(JSON.parse(sessionStorage.getItem('tutor-intent'))).toEqual({
      type: 'review',
      tutorId: 4,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Написать' }));
    expect(JSON.parse(sessionStorage.getItem('tutor-intent')).type).toBe('chat');
    expect(screen.getByRole('dialog', { name: 'Вход' })).toBeInTheDocument();
  });

  it('lets a signed-in student continue without saving an intent', () => {
    const onContinue = vi.fn();
    render(<GuestIntentActions tutorId={3} user={{ role: 'STUDENT' }} onContinue={onContinue} />);

    fireEvent.click(screen.getByRole('button', { name: 'Написать' }));

    expect(sessionStorage.getItem('tutor-intent')).toBeNull();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onContinue).toHaveBeenCalledWith({ type: 'chat', tutorId: 3, slotId: undefined });
  });
});
