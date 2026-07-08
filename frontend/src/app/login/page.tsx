"use client";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { KrInput } from "@/components/ui/KrInput";
import { KrButton } from "@/components/ui/KrButton";

function KrEyeOpenIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M2.5 12s3.6-5.5 9.5-5.5S21.5 12 21.5 12s-3.6 5.5-9.5 5.5S2.5 12 2.5 12Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="12"
        r="2.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function KrEyeClosedIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4.5 13c2.2 2 4.6 3 7.5 3s5.3-1 7.5-3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6 10.8l-1.5-1.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M9.2 9.4l-.9-2.1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M12 9v-2.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M14.8 9.4l.9-2.1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M18 10.8l1.5-1.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;

    setErr(null);
    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setErr("Email ou palavra-passe inválidos.");
        return;
      }

      router.replace("/admin/calendar");
    } catch (error) {
      console.error("[LoginPage] sign in failed", error);
      setErr("Não foi possível iniciar sessão. Tenta novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="krLoginPage">
      <div className="krLoginShell">
        <div className="krLoginBrand">
          <div className="krLoginBrand__logoWrap">
            <Image
              src="/krondle_fname_clear.png"
              alt="Krondle"
              fill
              priority
              className="krLoginBrand__logo"
            />
          </div>
        </div>

        <div className="krLoginCard">
          <div className="krLoginCard__head">
            <h1 className="krLoginCard__title">Login</h1>
          </div>

          <form className="krLoginForm" onSubmit={onSubmit}>
            <div className="krLoginField">
              <label className="krLoginLabel" htmlFor="email">
                Email
              </label>
              <KrInput
                id="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@negocio.com"
                type="email"
                autoComplete="email"
                required
                disabled={loading}
                invalid={!!err}
              />
            </div>

            <div className="krLoginField">
              <label className="krLoginLabel" htmlFor="password">
                Palavra-passe
              </label>

              <div className="krLoginPasswordWrap">
                <KrInput
                  id="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Introduz a tua palavra-passe"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  disabled={loading}
                  invalid={!!err}
                />

                <button
                  type="button"
                  className="krLoginPasswordToggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Esconder palavra-passe" : "Mostrar palavra-passe"}
                  aria-pressed={showPassword}
                  disabled={loading}
                >
                  <span className="krLoginPasswordToggle__icon">
                    {showPassword ? <KrEyeOpenIcon /> : <KrEyeClosedIcon />}
                  </span>
                </button>
              </div>
            </div>

            {err && <div className="krLoginError">{err}</div>}

            <KrButton
              type="submit"
              variant="primary"
              size="md"
              fullWidth
              disabled={loading}
              className="krLoginSubmit"
            >
              {loading ? "A entrar..." : "Entrar"}
            </KrButton>
          </form>
        </div>
      </div>

      <style jsx>{`
        .krLoginPage {
          min-height: 100dvh;
          display: grid;
          place-items: center;
          padding: 24px;
          background:
            radial-gradient(900px 500px at 20% -10%, rgba(76, 111, 255, 0.12), transparent 60%),
            radial-gradient(900px 500px at 90% 10%, rgba(130, 110, 255, 0.08), transparent 55%),
            radial-gradient(900px 650px at 50% 115%, rgba(6, 182, 212, 0.05), transparent 60%),
            #ffffff;
        }

        .krLoginShell {
          position: relative;
          width: 100%;
          max-width: 520px;
          padding-top: 88px;
          transform: translateY(-18px);
        }

        .krLoginBrand {
          position: absolute;
          left: 50%;
          top: 0;
          transform: translate(-50%, -86px);
          display: flex;
          justify-content: center;
          width: 100%;
          margin-bottom: 0;
          pointer-events: none;
        }

        .krLoginBrand__logoWrap {
          position: relative;
          width: 400px;
          aspect-ratio: 320 / 64;
          filter: drop-shadow(0 10px 22px rgba(0, 0, 0, 0.18));
          opacity: 0.98;
        }

        .krLoginBrand__logo {
          object-fit: contain;
          object-position: center;
        }

        .krLoginCard {
          border: 1px solid #dbe3f0;
          border-radius: 22px;
          background: #ffffff;
          box-shadow:
            0 24px 70px rgba(15, 23, 42, 0.12),
            0 10px 28px rgba(99, 102, 241, 0.1),
            0 2px 8px rgba(15, 23, 42, 0.05);
          padding: 24px;
        }

        .krLoginCard__head {
          margin-bottom: 16px;
          display: flex;
          justify-content: center;
        }

        .krLoginCard__title {
          margin: 0;
          font-size: 30px;
          line-height: 1.08;
          font-weight: 800;
          letter-spacing: -0.3px;
          color: #0f172a;
          text-align: center;
        }

        .krLoginForm {
          display: grid;
          gap: 14px;
        }

        .krLoginField {
          display: grid;
          gap: 8px;
        }

        .krLoginLabel {
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.15px;
          color: #0f172a;
        }

        .krLoginPasswordWrap {
          position: relative;
        }

        .krLoginPasswordWrap :global(input) {
          padding-right: 56px;
        }

        .krLoginPasswordWrap :global(input::-ms-reveal),
        .krLoginPasswordWrap :global(input::-ms-clear) {
          display: none;
        }

        .krLoginPasswordToggle {
          position: absolute;
          top: 50%;
          right: 14px;
          transform: translateY(-50%);
          width: 30px;
          height: 30px;
          border: 0;
          background: transparent;
          padding: 0;
          margin: 0;
          display: grid;
          place-items: center;
          cursor: pointer;
          color: #7b8499;
          border-radius: 999px;
          transition:
            color 120ms ease,
            transform 120ms ease,
            opacity 120ms ease;
        }

        .krLoginPasswordToggle:hover:not(:disabled) {
          color: #4b5563;
        }

        .krLoginPasswordToggle:active:not(:disabled) {
          transform: translateY(-50%) scale(0.96);
        }

        .krLoginPasswordToggle:disabled {
          cursor: default;
          opacity: 0.55;
        }

        .krLoginPasswordToggle__icon {
          width: 22px;
          height: 22px;
          display: block;
        }

        .krLoginPasswordToggle__icon :global(svg) {
          width: 100%;
          height: 100%;
          display: block;
        }

        .krLoginError {
          border: 1px solid #fecaca;
          background: #fef2f2;
          color: #b91c1c;
          border-radius: 14px;
          padding: 10px 12px;
          font-size: 13px;
          font-weight: 700;
          line-height: 1.4;
        }

        :global(button.krBtn.krLoginSubmit[data-variant="primary"]) {
          height: 48px;
          border-radius: 14px;
          font-size: 15px;
          font-weight: 850;
          margin-top: 6px;
          color: #ffffff !important;
          border-color: #556bff !important;
          background: linear-gradient(180deg, #8b97ff 0%, #6a7dff 100%) !important;
          box-shadow:
            0 18px 36px rgba(98, 119, 255, 0.4),
            inset 0 1px 0 rgba(255, 255, 255, 0.24) !important;
          transition:
            transform 120ms ease,
            box-shadow 120ms ease,
            background 120ms ease,
            border-color 120ms ease,
            opacity 120ms ease;
        }

        :global(button.krBtn.krLoginSubmit[data-variant="primary"]:hover:not(:disabled)) {
          color: #ffffff !important;
          border-color: #4359f0 !important;
          background: linear-gradient(180deg, #7485ff 0%, #4f66f5 100%) !important;
          box-shadow:
            0 20px 40px rgba(79, 102, 245, 0.44),
            inset 0 1px 0 rgba(255, 255, 255, 0.18) !important;
          transform: translateY(-1px);
        }

        :global(button.krBtn.krLoginSubmit[data-variant="primary"]:active:not(:disabled)) {
          transform: translateY(0);
          box-shadow:
            0 12px 24px rgba(79, 102, 245, 0.32),
            inset 0 1px 0 rgba(255, 255, 255, 0.14) !important;
        }

        :global(button.krBtn.krLoginSubmit[data-variant="primary"]:disabled) {
          color: #ffffff !important;
          opacity: 0.88;
          border-color: #8b97ff !important;
          background: linear-gradient(180deg, #a9b2ff 0%, #8e9cff 100%) !important;
          box-shadow:
            0 8px 18px rgba(98, 119, 255, 0.2),
            inset 0 1px 0 rgba(255, 255, 255, 0.18) !important;
        }

        @media (max-width: 640px) {
          .krLoginPage {
            padding: 16px;
          }

          .krLoginShell {
            max-width: 100%;
            padding-top: 64px;
            transform: translateY(-8px);
          }

          .krLoginBrand {
            transform: translate(-50%, -60px);
          }

          .krLoginBrand__logoWrap {
            width: 260px;
          }

          .krLoginCard {
            padding: 20px;
            border-radius: 20px;
          }

          .krLoginCard__title {
            font-size: 28px;
          }
        }
      `}</style>
    </div>
  );
}