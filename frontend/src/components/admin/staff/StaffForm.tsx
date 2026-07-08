"use client";

import StaffAvatarCropModal from "./StaffAvatarCropModal";
import { ChangeEvent } from "react";
import { getStaffAvatarUrl } from "@/lib/staffAvatar";
import { useEffect, useMemo, useState } from "react";
import { KrInput } from "@/components/ui/KrInput";
import { KrField } from "@/components/ui/KrField";
import { KrButton } from "@/components/ui/KrButton";
import { KrSelect, type KrSelectOption } from "@/components/ui/KrSelect";
import {
  KrMultiSelect,
  type KrMultiSelectOption,
} from "@/components/ui/KrMultiSelect";

import type {
  AdminStaffDTO,
} from "@/lib/api/endpoints/admin/staff";
import { getAdminStaffServices } from "@/lib/api/endpoints/admin/assignments";
import type { AdminServiceDTO } from "@/lib/api/endpoints/admin/services";

type Props =
  | {
      mode: "create";
      initial?: Partial<AdminStaffDTO>;
      allStaff: AdminStaffDTO[];
      allServices: AdminServiceDTO[];
      onSubmit: (values: any) => Promise<void>;
      onCancel: () => void;
    }
  | {
      mode: "edit";
      initial: Partial<AdminStaffDTO>;
      allStaff: AdminStaffDTO[];
      allServices: AdminServiceDTO[];
      onSubmit: (values: any) => Promise<void>;
      onCancel: () => void;
    };

function normalize(v: string) {
  const s = v.trim();
  return s.length ? s : "";
}

function isLikelyE164(v: string) {
  return /^\+[1-9]\d{6,14}$/.test(v);
}

function isLikelyEmail(v: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

function safeColor(v: string) {
  const s = normalize(v);
  return /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(s) ? s : "";
}

const COUNTRY_PREFIXES = ["+351", "+34", "+33", "+44", "+49", "+1", "Outro…"] as const;
type CountryPrefix = (typeof COUNTRY_PREFIXES)[number];

function onlyDigits(s: string) {
  return s.replace(/\D/g, "");
}

function splitPhoneE164(value?: string | null): {
  prefix: CountryPrefix;
  national: string;
  full: string;
} {
  const raw = normalize(value ?? "");

  if (!raw) {
    return { prefix: "+351", national: "", full: "" };
  }

  for (const p of COUNTRY_PREFIXES) {
    if (p === "Outro…") continue;
    if (raw.startsWith(p)) {
      return {
        prefix: p,
        national: onlyDigits(raw.slice(p.length)),
        full: "",
      };
    }
  }

  return {
    prefix: "Outro…",
    national: "",
    full: raw,
  };
}

export default function StaffForm(props: Props) {
  const { mode, initial, allStaff, allServices, onSubmit, onCancel } = props;

  const [name, setName] = useState(initial?.name ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");

  const initialPhoneState = useMemo(
    () => splitPhoneE164(initial?.phone_e164),
    [initial?.phone_e164]
  );

  const [prefix, setPrefix] = useState<CountryPrefix>(initialPhoneState.prefix);
  const [phoneNational, setPhoneNational] = useState(initialPhoneState.national);
  const [phoneFullE164, setPhoneFullE164] = useState(initialPhoneState.full);
  const [phoneTouched, setPhoneTouched] = useState(false);

  const [titleField, setTitleField] = useState(initial?.title ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [active, setActive] = useState(initial?.active ?? true);
  const [colorHex, setColorHex] = useState(initial?.color_hex ?? "");

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(initial?.avatar_path ? getStaffAvatarUrl(initial.avatar_path) : "");
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarCropOpen, setAvatarCropOpen] = useState(false);
  const [avatarCropSrc, setAvatarCropSrc] = useState("");
  const [avatarCropName, setAvatarCropName] = useState("avatar.png");

  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [loadingAssignedServices, setLoadingAssignedServices] = useState(false);

  useEffect(() => {
    const nextPhone = splitPhoneE164(initial?.phone_e164);
    setAvatarFile(null);
    setAvatarPreview(initial?.avatar_path ? getStaffAvatarUrl(initial.avatar_path) : "");
    setRemoveAvatar(false);
    setAvatarError(null);
    setAvatarCropOpen(false);
    setAvatarCropSrc("");
    setAvatarCropName("avatar.png");
    setName(initial?.name ?? "");
    setEmail(initial?.email ?? "");
    setPrefix(nextPhone.prefix);
    setPhoneNational(nextPhone.national);
    setPhoneFullE164(nextPhone.full);
    setPhoneTouched(false);
    setTitleField(initial?.title ?? "");
    setNotes(initial?.notes ?? "");
    setActive(initial?.active ?? true);
    setColorHex(initial?.color_hex ?? "");

    if (mode === "create") {
      setSelectedServiceIds([]);
    }
  }, [initial, mode]);

  useEffect(() => {
    if (mode !== "edit" || !initial?.id) {
      setSelectedServiceIds([]);
      return;
    }

    const ac = new AbortController();
    setLoadingAssignedServices(true);

    getAdminStaffServices({ staff_id: initial.id, signal: ac.signal })
      .then((dto) => {
        setSelectedServiceIds(dto.services.map((s) => s.id));
      })
      .catch((e: any) => {
        if (e?.name === "AbortError") return;
        console.error("[StaffForm] failed to load assigned services:", e);
        setSelectedServiceIds([]);
      })
      .finally(() => setLoadingAssignedServices(false));

    return () => ac.abort();
  }, [mode, initial?.id]);

  const [saving, setSaving] = useState(false);

  const nameOk = useMemo(() => normalize(name).length >= 2, [name]);

  const emailOk = useMemo(() => {
    const e = normalize(email);
    return isLikelyEmail(e);
  }, [email]);

  const prefixOptions: KrSelectOption[] = useMemo(
    () => COUNTRY_PREFIXES.map((p) => ({ value: p, label: p })),
    []
  );

  const phoneE164 = useMemo(() => {
    if (prefix === "Outro…") return normalize(phoneFullE164);
    const nat = onlyDigits(phoneNational).slice(0, 9);
    return `${prefix}${nat}`;
  }, [prefix, phoneNational, phoneFullE164]);

  const phoneOk = useMemo(() => {
    if (prefix === "Outro…") return isLikelyE164(phoneE164);
    return onlyDigits(phoneNational).length === 9;
  }, [prefix, phoneE164, phoneNational]);

  const titleOk = useMemo(() => normalize(titleField).length >= 2, [titleField]);

  const displayColor = useMemo(() => safeColor(colorHex) || "#4f46e5", [colorHex]);

  const normalizedSelectedColor = useMemo(() => {
    const c = safeColor(colorHex);
    return c ? c.toLowerCase() : "";
  }, [colorHex]);

  const colorTaken = useMemo(() => {
    if (!normalizedSelectedColor) return false;

    return allStaff.some((s) => {
      const existing = safeColor(s.color_hex ?? "");
      if (!existing) return false;

      if (mode === "edit" && s.id === initial?.id) return false;

      return existing.toLowerCase() === normalizedSelectedColor;
    });
  }, [allStaff, normalizedSelectedColor, mode, initial]);

  const servicesOk = selectedServiceIds.length > 0;

  const serviceOptions: KrMultiSelectOption[] = useMemo(
    () =>
      allServices
        .filter((s) => s.active)
        .map((s) => ({
          value: s.id,
          label: s.name,
          right: `${s.duration_min} min${s.buffer_min ? ` • +${s.buffer_min}` : ""}`,
        })),
    [allServices]
  );
  useEffect(() => {
    const activeIds = new Set(allServices.filter((s) => s.active).map((s) => s.id));

    setSelectedServiceIds((prev) => prev.filter((id) => activeIds.has(id)));
  }, [allServices]);

  const canSave =
    nameOk &&
    emailOk &&
    phoneOk &&
    titleOk &&
    servicesOk &&
    !colorTaken &&
    !saving &&
    !loadingAssignedServices;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;

    setSaving(true);
    try {
      const payload: any = { name: normalize(name), active };

      const e1 = normalize(email);
      payload.email = e1;

      const p1 = normalize(phoneE164);
      payload.phone_e164 = p1;

      const t1 = normalize(titleField);
      payload.title = t1;

      const n1 = normalize(notes);
      if (n1) payload.notes = n1;

      const c1 = safeColor(colorHex);
      if (c1) payload.color_hex = c1;

      payload.service_ids = selectedServiceIds;

      payload.avatar_file = avatarFile;
      payload.remove_avatar = removeAvatar;

      await onSubmit(payload);
    } finally {
      setSaving(false);
    }
  }

  const initials = useMemo(() => {
    const base = normalize(name);
    if (!base) return "?";

    return base
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("");
  }, [name]);

  function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const okTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!okTypes.includes(file.type)) {
      setAvatarError("Formato inválido. Usa JPG, PNG ou WEBP.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setAvatarError("A imagem excede o limite de 5MB.");
      return;
    }

    const src = URL.createObjectURL(file);

    setAvatarError(null);
    setAvatarCropSrc(src);
    setAvatarCropName(file.name || "avatar.png");
    setAvatarCropOpen(true);
  }

  function handleApplyAvatarCrop(file: File, previewUrl: string) {
    setAvatarFile(file);
    setAvatarPreview(previewUrl);
    setRemoveAvatar(false);
    setAvatarError(null);
    setAvatarCropOpen(false);
    setAvatarCropSrc("");
  }

  function handleOpenAvatarAdjust() {
    if (!avatarPreview) return;
    setAvatarCropSrc(avatarPreview);
    setAvatarCropName(avatarFile?.name || "avatar.png");
    setAvatarCropOpen(true);
  }

  function handleRemoveAvatar() {
  setAvatarFile(null);
  setRemoveAvatar(true);
  setAvatarPreview("");
  setAvatarError(null);
  setAvatarCropOpen(false);
  setAvatarCropSrc("");
  setAvatarCropName("avatar.png");
}

  return (
    <form onSubmit={handleSubmit} className="krSF">
      <div className="krSF__stack">
        <KrField label="Nome" error={!nameOk ? "Mínimo 2 caracteres." : undefined}>
          <KrInput value={name} onChange={(e) => setName(e.target.value)} />
        </KrField>
        <KrField label="Foto">
          <div className="krSF__avatarRow">
            <div className={`krSF__avatar ${avatarPreview ? "krSF__avatar--clickable" : ""}`}
              onClick={handleOpenAvatarAdjust}
              role={avatarPreview ? "button" : undefined}
              tabIndex={avatarPreview ? 0 : -1}
              onKeyDown={(e) => {
                if (!avatarPreview) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleOpenAvatarAdjust();
                }
              }}
            >
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt={name || "Avatar"}
                  className="krSF__avatarImg"
                />
              ) : (
                <span className="krSF__avatarFallback">{initials}</span>
              )}
            </div>

            <div className="krSF__avatarMeta">
              <input
                id="krStaffAvatarInput"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="krSF__avatarInput"
                onChange={handleAvatarChange}
                disabled={saving}
              />

              <div className="krSF__avatarActions">
                <label htmlFor="krStaffAvatarInput" className="krSF__avatarPick">
                  Escolher foto
                </label>

                {(avatarPreview || initial?.avatar_path) && (
                  <button
                    type="button"
                    className="krSF__avatarRemove"
                    onClick={handleRemoveAvatar}
                    disabled={saving}
                  >
                    Remover
                  </button>
                )}
              </div>

              <div className="krSF__avatarHelp">
                Escolhe uma foto e ajusta arrastando a imagem. PNG, JPG ou WEBP até 5MB.
              </div>

              {avatarError ? <div className="krSF__avatarError">{avatarError}</div> : null}
            </div>
          </div>
        </KrField>

        <KrField label="Email" error={!emailOk ? "Email obrigatório e válido." : undefined}>
          <KrInput
            type="email"
            value={email ?? ""}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@exemplo.com"
            invalid={!emailOk}
          />
        </KrField>

        <KrField label="Telefone" error={!phoneOk ? "Telefone obrigatório e válido." : undefined}>
          <div className={`krSF__phone ${phoneTouched && !phoneOk ? "krSF__phone--bad" : ""}`}>
            <div className="krSF__prefixWrap">
              <KrSelect
                portal={true}
                value={prefix}
                options={prefixOptions}
                onChange={(v) => {
                  setPhoneTouched(true);
                  setPrefix(v as CountryPrefix);
                }}
                disabled={saving}
                placeholder="+351"
              />
            </div>

            {prefix !== "Outro…" ? (
              <input
                className="krSF__phoneInput"
                placeholder="9XXXXXXXX"
                inputMode="numeric"
                value={phoneNational}
                onChange={(e) => {
                  setPhoneTouched(true);
                  setPhoneNational(onlyDigits(e.target.value).slice(0, 9));
                }}
                disabled={saving}
              />
            ) : (
              <input
                className="krSF__phoneInput"
                placeholder="+351912345678"
                value={phoneFullE164}
                onChange={(e) => {
                  setPhoneTouched(true);
                  setPhoneFullE164(e.target.value);
                }}
                disabled={saving}
              />
            )}
          </div>
        </KrField>

        <KrField label="Título/Função" error={!titleOk ? "Função obrigatória." : undefined}>
          <KrInput
            value={titleField ?? ""}
            onChange={(e) => setTitleField(e.target.value)}
            placeholder='Ex: "Barbeiro"'
            invalid={!titleOk}
          />
        </KrField>

        <KrField
          label="Cor"
          error={colorTaken ? "Esta cor já está atribuída a outro colaborador." : undefined}
        >
        <div className="krSF__colorRow">
          <label className="krSF__colorPicker" title={displayColor}>
            <span
              className="krSF__colorDot"
              style={{ background: displayColor }}
              aria-hidden="true"
            />

            <input
              type="color"
              value={displayColor}
              onChange={(e) => setColorHex(e.target.value)}
              className="krSF__colorInput"
              aria-label="Escolher cor"
              disabled={saving}
            />
          </label>

          <span className="krSF__colorText">{displayColor}</span>
        </div>  
        </KrField>

        <KrField
          label="Serviços"
          error={!servicesOk ? "Seleciona pelo menos um serviço." : undefined}
        >
          <KrMultiSelect
            portal={true}
            values={selectedServiceIds}
            options={serviceOptions}
            onChange={setSelectedServiceIds}
            placeholder={loadingAssignedServices ? "A carregar serviços..." : "Selecionar serviços..."}
            searchable
            searchPlaceholder="Pesquisar serviço..."
            disabled={saving || loadingAssignedServices}
          />
        </KrField>

        <KrField label="Notas">
          <textarea
            value={notes ?? ""}
            onChange={(e) => setNotes(e.target.value)}
            className="krSF__textarea"
            rows={3}
            placeholder="Notas internas..."
          />
        </KrField>

        <div className="krSF__activeRow">
          <div className="krSF__activeTxt">
            <div className="krSF__activeLabel">Ativo</div>
          </div>

          <button
            type="button"
            className={`krSwitch ${active ? "isOn" : ""}`}
            role="switch"
            aria-checked={active}
            aria-label="Ativar staff"
            onClick={() => setActive((v) => !v)}
          >
            <span className="krSwitch__thumb" />
          </button>
        </div>
      </div>

      <div className="krSF__actions">
        <KrButton variant="default" type="button" onClick={onCancel} disabled={saving} fullWidth>
          Cancelar
        </KrButton>

        <KrButton variant="primary" type="submit" disabled={!canSave} fullWidth>
          {saving ? "A guardar…" : mode === "create" ? "Criar" : "Guardar"}
        </KrButton>
      </div>

      <StaffAvatarCropModal
        open={avatarCropOpen}
        imageSrc={avatarCropSrc}
        fileName={avatarCropName}
        onClose={() => {
          setAvatarCropOpen(false);
          setAvatarCropSrc("");
        }}
        onApply={handleApplyAvatarCrop}
      />

      <style jsx>{`

        .krSF__avatar--clickable {
          cursor: pointer;
        }

        .krSF__avatar--clickable:hover {
          border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 18%, transparent);
        }

        .krSF__avatarRow {
          display: flex;
          align-items: center;
          gap: 14px;
        }

        .krSF__avatar {
          width: 64px;
          height: 64px;
          border-radius: 999px;
          overflow: hidden;
          border: 1px solid var(--border);
          background: var(--panel2);
          flex: 0 0 auto;
          display: grid;
          place-items: center;
        }

        .krSF__avatarImg {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .krSF__avatarFallback {
          font-size: 18px;
          font-weight: 800;
          color: var(--text);
        }

        .krSF__avatarMeta {
          display: grid;
          gap: 8px;
          min-width: 0;
        }

        .krSF__avatarInput {
          display: none;
        }

        .krSF__avatarActions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .krSF__avatarPick {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 34px;
          padding: 0 12px;
          border-radius: 12px;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }

        .krSF__avatarPick:hover {
          background: color-mix(in srgb, var(--panel2) 70%, rgba(255, 255, 255, 0.08));
        }

        .krSF__avatarRemove {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 34px;
          padding: 0 12px;
          border-radius: 12px;
          border: 1px solid color-mix(in srgb, #ef4444 35%, var(--border));
          background: color-mix(in srgb, #ef4444 12%, var(--panel2));
          color: color-mix(in srgb, #ef4444 18%, var(--text));
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }

        .krSF__avatarHelp {
          font-size: 12px;
          color: var(--muted);
          font-weight: 600;
        }

        .krSF__avatarError {
          font-size: 12px;
          color: #ef4444;
          font-weight: 700;
        }
          
        .krSF {
          display: grid;
          gap: 12px;
          min-width: 0;
        }

        .krSF__stack {
          display: grid;
          gap: 14px;
          min-width: 0;
        }

        .krSF__actions {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          margin-top: 2px;
        }

        .krSF__stack :global(*) {
          min-width: 0;
        }

        .krSF__textarea {
          width: 100%;
          border-radius: 14px;
          padding: 10px 12px;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
          outline: none;
          font-size: 13px;
          font-weight: 600;
          transition: box-shadow 120ms ease, border-color 120ms ease, background 120ms ease, opacity 120ms ease;
          box-sizing: border-box;
        }

        .krSF__textarea::placeholder {
          color: var(--muted);
          font-weight: 600;
        }

        .krSF__textarea:hover {
          background: color-mix(in srgb, var(--panel2) 70%, rgba(255, 255, 255, 0.08));
        }

        .krSF__textarea:focus {
          border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 25%, transparent);
        }

        .krSF__colorRow {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .krSF__colorPicker {
          position: relative;
          width: 22px;
          height: 22px;
          flex: 0 0 auto;
          display: block;
          border-radius: 999px;
          overflow: hidden;
        }

        .krSF__colorDot {
          width: 100%;
          height: 100%;
          display: block;
          border-radius: 999px;
          border: 2px solid var(--border);
          transition: transform 120ms ease, border-color 120ms ease, filter 120ms ease;
          box-sizing: border-box;
        }

        .krSF__colorPicker:hover .krSF__colorDot {
          transform: scale(1.08);
          border-color: color-mix(in srgb, var(--brand) 55%, var(--border));
          filter: brightness(1.05);
        }

        .krSF__colorPicker:focus-within .krSF__colorDot {
          border-color: color-mix(in srgb, var(--brand) 55%, var(--border));
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 25%, transparent);
        }

        .krSF__colorInput {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          opacity: 0;
          cursor: pointer;
          border: 0;
          padding: 0;
          margin: 0;
          appearance: none;
          -webkit-appearance: none;
          background: transparent;
        }

        .krSF__colorInput:disabled {
          cursor: not-allowed;
        }

        .krSF__colorText {
          font-size: 12px;
          font-weight: 650;
          color: var(--muted);
          user-select: none;
        }

        .krSF__phone {
          display: flex;
          align-items: stretch;
          height: 44px;
          border-radius: 16px;
          border: 1px solid var(--border);
          background: var(--panel2);
          overflow: visible;
        }

        .krSF__phone--bad {
          border-color: color-mix(in srgb, #ef4444 35%, var(--border));
        }

        .krSF__prefixWrap {
          width: 110px;
          border-right: 1px solid var(--border);
          display: flex;
          align-items: stretch;
          padding: 0;
        }

        .krSF__prefixWrap :global(.krS__label) {
          display: none;
        }

        .krSF__prefixWrap :global(.krS__btn) {
          height: 100%;
          border: 0;
          border-radius: 0;
          background: transparent;
          padding: 0 12px;
        }

        .krSF__phoneInput {
          flex: 1;
          height: 100%;
          padding: 0 12px;
          border: 0;
          outline: none;
          background: transparent;
          color: var(--text);
          font-weight: 600;
          font-size: 13px;
          min-width: 0;
        }

        .krSF__phoneInput::placeholder {
          color: var(--muted);
          font-weight: 600;
        }

        .krSF__activeRow {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-top: 2px;
        }

        .krSF__activeTxt {
          display: grid;
          gap: 2px;
          min-width: 0;
        }

        .krSF__activeLabel {
          font-size: 13px;
          font-weight: 800;
          color: var(--text);
          line-height: 1.1;
        }

        .krSwitch {
          width: 62px;
          height: 34px;
          border-radius: 999px;
          border: 1px solid var(--border);
          background: color-mix(in srgb, var(--panel2) 70%, rgba(255,255,255,.05));
          position: relative;
          cursor: pointer;
          padding: 0;
          transition: background 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
          flex: 0 0 auto;
        }

        .krSwitch:hover {
          background: color-mix(in srgb, var(--panel2) 62%, rgba(255,255,255,.08));
        }

        .krSwitch:focus-visible {
          outline: none;
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 25%, transparent);
          border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
        }

        .krSwitch__thumb {
          position: absolute;
          top: 50%;
          left: 6px;
          width: 24px;
          height: 24px;
          border-radius: 999px;
          transform: translateY(-50%);
          background: color-mix(in srgb, var(--text) 14%, white);
          box-shadow: 0 10px 18px rgba(0,0,0,.22);
          transition: left 160ms ease, background 160ms ease;
        }

        .krSwitch.isOn {
          background: color-mix(in srgb, var(--brand) 22%, var(--panel2));
          border-color: color-mix(in srgb, var(--brand) 40%, var(--border));
        }

        .krSwitch.isOn .krSwitch__thumb {
          left: calc(100% - 6px - 24px);
          background: white;
        }

        @media (max-width: 520px) {
          .krSF__actions {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </form>
  );
}