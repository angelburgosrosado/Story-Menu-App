// @vitest-environment jsdom
/** The homepage and the pages around signing in */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../i18n';
import i18n from '../i18n';
import { Home } from '../Home';
import { BOOK } from '../home/samples';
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
        fireEvent.change(screen.getByLabelText('What happens?'), { target: { value: ' A fox finds a dragon ' } });
        fireEvent.click(screen.getByRole('button', { name: 'Start this story' }));
        expect(go).toHaveBeenCalledWith('signup');
        expect(sessionStorage.getItem('story_menu_page')).toBe('start');
        expect(takeIdea()).toEqual({ premise: 'A fox finds a dragon', artStyle: 'Modern editorial', format: 'story' });
        expect(takeIdea()).toBeNull();
    });
    it('is about the person they name, in the story they picked, until they write their own', () => {
        render(<Home signedIn onNavigate={vi.fn()} />);
        const line = () => (screen.getByLabelText('What happens?') as HTMLTextAreaElement).value;
        fireEvent.change(screen.getByLabelText('Who is it about?'), { target: { value: 'Marcus' } });
        fireEvent.click(screen.getByRole('button', { name: 'Café on the moon' }));
        expect(line()).toMatch(/^Marcus runs the only café on the moon/);
        fireEvent.change(screen.getByLabelText('What happens?'), { target: { value: 'My own line' } });
        fireEvent.change(screen.getByLabelText('Who is it about?'), { target: { value: 'Ana' } });
        expect(line()).toBe('My own line');
    });
    it('goes straight to the Studio for someone signed in, with the style they picked', () => {
        const go = vi.fn();
        render(<Home signedIn onNavigate={go} />);
        fireEvent.click(screen.getByRole('button', { name: 'Soft watercolor' }));
        fireEvent.click(screen.getByRole('button', { name: 'Start in this look' }));
        expect(go).toHaveBeenCalledWith('studio');
        const idea = takeIdea();
        expect(idea).toEqual({ premise: undefined, artStyle: 'Soft watercolor', format: 'story' });
        expect(ART_STYLES).toHaveProperty(idea!.artStyle!);
    });
    it('starts the form that is on show', () => {
        render(<Home signedIn onNavigate={vi.fn()} />);
        for (const [name, start, format] of [['Picture book', 'Make a picture book', 'picture-book'], ['Comic', 'Make a comic', 'comic']]) {
            fireEvent.click(screen.getByRole('button', { name }));
            fireEvent.click(screen.getByRole('button', { name: start }));
            expect(takeIdea()?.format).toBe(format);
        }
    });
    it('is ignored when it is empty or unreadable', () => {
        keepIdea({ premise: '   ' });
        expect(takeIdea()).toBeNull();
        sessionStorage.setItem('story_menu_idea', '{broken');
        expect(takeIdea()).toBeNull();
    });
});

describe('the samples', () => {
    it('opens the whole short story, and turns the pages of the picture book', () => {
        render(<Home signedIn={false} onNavigate={vi.fn()} />);
        expect(screen.queryByText('The lemon left a bright circle in his palm.')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Read the whole story/ }));
        expect(screen.getByText('The lemon left a bright circle in his palm.')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Picture book' }));
        for (const page of BOOK) { expect(screen.getByText(page.words)).toBeTruthy(); fireEvent.click(screen.getByRole('button', { name: /Turn the page|Start again/ })); }
        expect(screen.getByText(BOOK[0].words)).toBeTruthy();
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
