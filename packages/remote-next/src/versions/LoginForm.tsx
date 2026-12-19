"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions.js";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { error: null });
  return (
    <form action={action} className="rv-login">
      <label htmlFor="rv-token" className="rv-label">
        Token de administração
      </label>
      <div className="rv-login-row">
        <input
          id="rv-token"
          name="token"
          type="password"
          autoComplete="current-password"
          required
          className="rv-input"
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "rv-token-error" : "rv-token-help"}
        />
        <button type="submit" className="rv-btn rv-btn-primary" disabled={pending}>
          {pending ? "Conferindo…" : "Entrar"}
        </button>
      </div>
      {state.error ? (
        <p id="rv-token-error" className="rv-error" role="alert">
          {state.error}
        </p>
      ) : (
        <p id="rv-token-help" className="rv-help">
          Definido em <code>REMOTE_ADMIN_TOKEN</code> no ambiente deste micro front-end.
        </p>
      )}
    </form>
  );
}
