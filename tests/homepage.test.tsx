// @vitest-environment jsdom
/** The homepage and the pages around signing in */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../i18n';
import i18n from '../i18n';
import { Home } from '../Home';
import { keepIdea, takeIdea } from '../homeIdea';
import { LoginPage } from '../LoginPage';
import { SignupPage } from '../SignupPage';
import { ART_STYLES } from '../studio/story';

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

describe('an idea from the homepage', () => {
    it('waits through signing up, then goes to the Studio once', () => {
        const go = vi.fn();
        render(<Home signedIn={false} onNavigate={go} />);
        fireEvent.change(screen.getByLabelText('So, what happens?'), { target: { value: ' A fox finds a dragon ' } });
        fireEvent.click(screen.getByRole('button', { name: '8 panels' }));
        fireEvent.click(screen.getByRole('button', { name: 'Draw it!' }));
        expect(go).toHaveBeenCalledWith('signup');
        expect(sessionStorage.getItem('story_menu_page')).toBe('start');
        expect(takeIdea()).toEqual({ premise: 'A fox finds a dragon', artStyle: undefined, panelCount: 8 });
        expect(takeIdea()).toBeNull();
    });
    it('goes straight to the Studio for someone signed in, with the style they picked', () => {
        const go = vi.fn();
        render(<Home signedIn onNavigate={go} />);
        fireEvent.click(screen.getByRole('button', { name: 'Soft watercolor' }));
        fireEvent.click(screen.getByRole('button', { name: 'Start in this style' }));
        expect(go).toHaveBeenCalledWith('studio');
        const idea = takeIdea();
        expect(idea).toEqual({ premise: undefined, artStyle: 'Soft watercolor', panelCount: 6 });
        expect(ART_STYLES).toHaveProperty(idea!.artStyle!);
    });
    it('is ignored when it is empty or unreadable', () => {
        keepIdea({ premise: '   ' });
        expect(takeIdea()).toBeNull();
        sessionStorage.setItem('story_menu_idea', '{broken');
        expect(takeIdea()).toBeNull();
    });
});

describe('the comics to read', () => {
    it('shows the one that was picked, described for people who cannot see it', () => {
        render(<Home signedIn={false} onNavigate={vi.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: /clock tower ?The Clockwork Team$/ }));
        expect(screen.getByAltText(/the town clock chimed again/)).toBeTruthy();
        expect(screen.queryByAltText(/watched over by two new friends/)).toBeNull();
    });
});

describe('signing in and up', () => {
    it('asks for the password length the server wants', () => {
        render(<SignupPage onSuccess={vi.fn()} onSwitchToLogin={vi.fn()} />);
        expect((screen.getByLabelText('Password') as HTMLInputElement).minLength).toBe(8);
    });
    it('takes a typed address along to the password reset', () => {
        const forgot = vi.fn();
        render(<LoginPage onSuccess={vi.fn()} onSwitchToSignup={vi.fn()} onForgotPassword={forgot} />);
        fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'a@b.c' } });
        fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
        expect(forgot).toHaveBeenCalledWith('a@b.c');
    });
});

it('no language claims a number of creators', () => {
    const words = JSON.stringify(i18n.options.resources);
    expect(words).not.toMatch(/300[.,\s\u00a0\u202f]?000|30万|30萬/);
});
