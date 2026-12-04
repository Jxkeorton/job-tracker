// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../auth/AuthContext';
import { AuthForm } from './AuthForm';

// The page gets login and register from useAuth, so replacing it means no API is needed.
vi.mock('../auth/AuthContext', () => ({ useAuth: vi.fn() }));

type Auth = ReturnType<typeof useAuth>;

const login = vi.fn<Auth['login']>();
const register = vi.fn<Auth['register']>();

function signedInAs(status: Auth['status']) {
  // The page only reads these three fields, so the rest of the auth state is left out.
  vi.mocked(useAuth).mockReturnValue({ status, login, register } as Partial<Auth> as Auth);
}

function renderPage(mode: 'login' | 'register') {
  return render(
    <MemoryRouter initialEntries={[`/${mode}`]}>
      <Routes>
        <Route path="/" element={<p>Home page</p>} />
        <Route path="/login" element={<AuthForm mode="login" />} />
        <Route path="/register" element={<AuthForm mode="register" />} />
      </Routes>
    </MemoryRouter>,
  );
}

const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

function type(label: string, value: string) {
  fireEvent.change(input(label), { target: { value } });
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });

function fillLogin(email = 'jo@example.com') {
  type('Email', email);
  type('Password', 'test-password');
}

function fillRegister(email = 'jo@example.com') {
  type('Firm name', 'Bloggs Building');
  type('Your name', 'Jo Bloggs');
  fillLogin(email);
}

beforeEach(() => {
  vi.resetAllMocks();
  signedInAs('anonymous');
});

afterEach(cleanup);

describe('AuthForm in login mode', () => {
  it('asks for an email and password only', () => {
    renderPage('login');

    expect(screen.getByRole('heading', { name: 'Log in' })).toBeDefined();
    expect(input('Email').type).toBe('email');
    expect(input('Password').autocomplete).toBe('current-password');
    expect(screen.queryByLabelText('Firm name')).toBeNull();
    expect(screen.queryByLabelText('Your name')).toBeNull();
  });

  it('logs in with tidied values and goes to the home page', async () => {
    renderPage('login');
    fillLogin('Jo@Example.COM');
    fireEvent.click(button('Log in'));

    expect(await screen.findByText('Home page')).toBeDefined();
    expect(login).toHaveBeenCalledExactlyOnceWith({
      email: 'jo@example.com',
      password: 'test-password',
    });
    expect(register).not.toHaveBeenCalled();
  });

  it('links to registration', () => {
    renderPage('login');
    fireEvent.click(screen.getByRole('link', { name: 'Register a new firm' }));

    expect(screen.getByRole('heading', { name: 'Register your firm' })).toBeDefined();
  });
});

describe('AuthForm in register mode', () => {
  it('also asks for the firm and user names, and a password of 8 or more', () => {
    renderPage('register');

    expect(input('Firm name').required).toBe(true);
    expect(input('Your name').required).toBe(true);
    expect(input('Password').minLength).toBe(8);
    expect(input('Password').autocomplete).toBe('new-password');
  });

  it('registers the firm and goes to the home page', async () => {
    renderPage('register');
    fillRegister();
    fireEvent.click(button('Create firm'));

    expect(await screen.findByText('Home page')).toBeDefined();
    expect(register).toHaveBeenCalledExactlyOnceWith({
      firmName: 'Bloggs Building',
      name: 'Jo Bloggs',
      email: 'jo@example.com',
      password: 'test-password',
    });
    expect(login).not.toHaveBeenCalled();
  });

  it('links back to login', () => {
    renderPage('register');
    fireEvent.click(screen.getByRole('link', { name: 'Already registered? Log in' }));

    expect(screen.getByRole('heading', { name: 'Log in' })).toBeDefined();
  });
});

describe('AuthForm errors', () => {
  // "jo@localhost" passes the browser's email check but not the shared Zod schema.
  it.each([
    ['login', fillLogin, 'Log in'],
    ['register', fillRegister, 'Create firm'],
  ] as const)('does not submit an invalid %s form', (mode, fill, submit) => {
    renderPage(mode);
    fill('jo@localhost');
    fireEvent.click(button(submit));

    expect(screen.getByRole('alert').textContent).toMatch(/email/i);
    expect(login).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
  });

  it('shows why the server refused and lets the user try again', async () => {
    login.mockRejectedValueOnce(new Error('Wrong email or password'));
    renderPage('login');
    fillLogin();
    fireEvent.click(button('Log in'));

    expect((await screen.findByRole('alert')).textContent).toBe('Wrong email or password');
    await waitFor(() => expect(button('Log in').disabled).toBe(false));

    fireEvent.click(button('Log in'));

    expect(await screen.findByText('Home page')).toBeDefined();
    expect(login).toHaveBeenCalledTimes(2);
  });

  it('shows a general message when the failure is not an Error', async () => {
    login.mockRejectedValueOnce('offline');
    renderPage('login');
    fillLogin();
    fireEvent.click(button('Log in'));

    expect((await screen.findByRole('alert')).textContent).toBe('Something went wrong');
  });
});

describe('AuthForm state', () => {
  it('disables the button while the request is running', async () => {
    let finish = () => {};
    login.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
    renderPage('login');
    fillLogin();
    fireEvent.click(button('Log in'));

    expect(button('Log in').disabled).toBe(true);

    finish();
    expect(await screen.findByText('Home page')).toBeDefined();
  });

  it('redirects someone who is already signed in', () => {
    signedInAs('authenticated');
    renderPage('login');

    expect(screen.getByText('Home page')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
