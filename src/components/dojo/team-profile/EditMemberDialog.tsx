/**
 * Edição da ficha do colaborador sem sair da página: dados pessoais (identificação, contato, endereço, emergência)
 * ou dados profissionais (cargo, datas, modalidades, graduação, registros, apresentação). Envia só os campos da parte
 * editada — `upsertTeamMember` faz atualização parcial.
 */
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BeltAuto } from "@/components/dojo/BeltSpecVisual";
import { upsertTeamMember } from "@/lib/dojo/team.functions";
import { maskCEP, maskCPF, maskPhone, onlyDigits } from "@/lib/br-masks";
import { MODALITY_CATALOG, modalityLabel, normalizeModality } from "@/lib/dojo/modalities";
import { degreeUnit, formatBeltFull, formatBeltName, formatDegree } from "@/lib/dojo/degree-label";
import { cn } from "@/lib/utils";
import { Field, SELECT_CLS } from "@/components/dojo/student-profile/ui";
import {
  EDUCATION_OPTIONS, GENDER_LABEL, MARITAL_LABEL, ROLE_OPTIONS, UF, memberModalities,
} from "./labels";

export type MemberEditPart = "dados" | "profissional";

/** Modalidade da faixa atual; sem faixa, a primeira modalidade que o professor ensina e que tem faixas. */
function initialBeltModality(member: any, belts: any[]) {
  const current = belts.find((b) => b.id === member.belt_id);
  if (current) return normalizeModality(current.modality);
  const withBelts = new Set(belts.map((b) => normalizeModality(b.modality)));
  return memberModalities(member.modalities).map(normalizeModality).find((m) => withBelts.has(m)) ?? "";
}

const str = (v: unknown) => (v == null ? "" : typeof v === "object" ? "" : String(v));
const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

function personalFrom(m: any) {
  return {
    full_name: str(m.full_name), birth_date: str(m.birth_date).slice(0, 10), gender: str(m.gender),
    cpf: maskCPF(str(m.cpf)), rg: str(m.rg), nationality: str(m.nationality), marital_status: str(m.marital_status),
    education_level: str(m.education_level), mother_name: str(m.mother_name), father_name: str(m.father_name),
    phone: maskPhone(str(m.phone)), whatsapp: maskPhone(str(m.whatsapp)), email: str(m.email),
    zip_code: maskCEP(str(m.zip_code)), address_street: str(m.address_street), address_number: str(m.address_number),
    address_complement: str(m.address_complement), address_neighborhood: str(m.address_neighborhood),
    city: str(m.city), state: str(m.state).toUpperCase(),
    emergency_contact_name: str(m.emergency_contact_name), emergency_contact_phone: maskPhone(str(m.emergency_contact_phone)),
    emergency_contact_relation: str(m.emergency_contact_relation), notes: str(m.notes),
  };
}

function professionalFrom(m: any) {
  return {
    role: str(m.role) || "teacher", admission_date: str(m.admission_date).slice(0, 10),
    termination_date: str(m.termination_date).slice(0, 10), professional_registry: str(m.professional_registry),
    modalities: memberModalities(m.modalities), specialties: str(m.specialties),
    belt_id: str(m.belt_id), belt_grade: m.belt_grade == null ? 0 : Number(m.belt_grade),
    confederation_name: str(m.confederation_name), confederation_number: str(m.confederation_number),
    biography: str(m.biography), mini_resume: str(m.mini_resume),
    pis_pasep: str(m.pis_pasep), ctps_number: str(m.ctps_number), ctps_series: str(m.ctps_series), cbo: str(m.cbo),
  };
}

export function EditMemberDialog({
  open, onOpenChange, part, member, belts, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  part: MemberEditPart;
  member: any;
  belts: any[];
  onSaved: () => void;
}) {
  const save = useServerFn(upsertTeamMember);
  const [p, setP] = useState(() => personalFrom(member));
  const [w, setW] = useState(() => professionalFrom(member));
  const [busy, setBusy] = useState(false);
  const [otherModality, setOtherModality] = useState("");
  const [beltModality, setBeltModality] = useState(() => initialBeltModality(member, belts));

  // Recarrega só ao abrir: um refetch em segundo plano não pode apagar o que está sendo digitado.
  useEffect(() => {
    if (!open) return;
    setP(personalFrom(member));
    setW(professionalFrom(member));
    setOtherModality("");
    setBeltModality(initialBeltModality(member, belts));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const setPf = (k: keyof typeof p, v: string) => setP((x) => ({ ...x, [k]: v }));
  const setWf = <K extends keyof typeof w>(k: K, v: (typeof w)[K]) => setW((x) => ({ ...x, [k]: v }));
  const hasLogin = !!member.user_id;

  const beltModalities = useMemo(() => {
    const ids = [...new Set(belts.map((b) => normalizeModality(b.modality)).filter(Boolean))];
    return ids.sort((a, b) => modalityLabel(a).localeCompare(modalityLabel(b)));
  }, [belts]);
  // As modalidades que o professor ensina aparecem primeiro na lista da graduação.
  const teaches = useMemo(() => new Set(w.modalities.map(normalizeModality)), [w.modalities]);
  const beltModalitiesMine = beltModalities.filter((m) => teaches.has(m));
  const beltModalitiesOther = beltModalities.filter((m) => !teaches.has(m));
  const beltOptions = useMemo(
    () => belts.filter((b) => normalizeModality(b.modality) === beltModality).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    [belts, beltModality],
  );
  const selBelt = belts.find((b) => b.id === w.belt_id) ?? null;
  const maxDegrees = Math.min(10, Number(selBelt?.max_degrees ?? 0));

  const lookupCep = async (value: string) => {
    const clean = value.replace(/\D/g, "");
    if (clean.length !== 8) return;
    try {
      const d = await (await fetch(`https://viacep.com.br/ws/${clean}/json/`)).json();
      if (d?.erro) return;
      setP((x) => ({
        ...x,
        address_street: x.address_street || d.logradouro || "",
        address_neighborhood: x.address_neighborhood || d.bairro || "",
        city: x.city || d.localidade || "",
        state: x.state || d.uf || "",
      }));
    } catch { /* consulta de CEP é opcional */ }
  };

  const toggleModality = (id: string) => {
    const has = w.modalities.some((m) => normalizeModality(m) === id);
    setWf("modalities", has ? w.modalities.filter((m) => normalizeModality(m) !== id) : [...w.modalities, id]);
  };
  const addOtherModality = () => {
    const v = otherModality.trim();
    if (!v) return;
    if (!w.modalities.some((m) => normalizeModality(m) === normalizeModality(v))) setWf("modalities", [...w.modalities, v]);
    setOtherModality("");
  };
  const customModalities = w.modalities.filter((m) => !MODALITY_CATALOG.some((c) => c.id === normalizeModality(m)));

  async function submit() {
    setBusy(true);
    try {
      if (part === "dados") {
        if (!p.full_name.trim()) throw new Error("Informe o nome completo.");
        if (p.cpf && onlyDigits(p.cpf).length !== 11) throw new Error("CPF incompleto.");
        if (p.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) throw new Error("E-mail inválido.");
        const data: Record<string, unknown> = {
          id: member.id,
          full_name: p.full_name.trim(),
          birth_date: orNull(p.birth_date), gender: orNull(p.gender), cpf: orNull(p.cpf), rg: orNull(p.rg),
          nationality: orNull(p.nationality), marital_status: orNull(p.marital_status),
          education_level: orNull(p.education_level), mother_name: orNull(p.mother_name), father_name: orNull(p.father_name),
          phone: orNull(p.phone), whatsapp: orNull(p.whatsapp),
          zip_code: orNull(p.zip_code), address_street: orNull(p.address_street), address_number: orNull(p.address_number),
          address_complement: orNull(p.address_complement), address_neighborhood: orNull(p.address_neighborhood),
          city: orNull(p.city), state: orNull(p.state.slice(0, 2)),
          emergency_contact_name: orNull(p.emergency_contact_name), emergency_contact_phone: orNull(p.emergency_contact_phone),
          emergency_contact_relation: orNull(p.emergency_contact_relation), notes: orNull(p.notes),
        };
        // Com login, o e-mail é a conta de acesso: não vai no envio (o servidor recusaria a troca).
        if (!hasLogin) data.email = p.email.trim() === "" ? null : p.email.trim().toLowerCase();
        await save({ data: data as any });
      } else {
        if (w.admission_date && w.termination_date && w.termination_date < w.admission_date) {
          throw new Error("A data de desligamento não pode ser antes da admissão.");
        }
        await save({
          data: {
            id: member.id,
            full_name: member.full_name,
            role: w.role as any,
            admission_date: orNull(w.admission_date), termination_date: orNull(w.termination_date),
            professional_registry: orNull(w.professional_registry),
            modalities: w.modalities, specialties: orNull(w.specialties),
            belt_id: w.belt_id || null,
            belt_grade: w.belt_id ? Math.min(Math.max(0, Number(w.belt_grade) || 0), maxDegrees || 10) : null,
            confederation_name: orNull(w.confederation_name), confederation_number: orNull(w.confederation_number),
            biography: orNull(w.biography), mini_resume: orNull(w.mini_resume),
            pis_pasep: orNull(w.pis_pasep), ctps_number: orNull(w.ctps_number), ctps_series: orNull(w.ctps_series), cbo: orNull(w.cbo),
          },
        });
      }
      toast.success(part === "dados" ? "Dados pessoais atualizados" : "Dados profissionais atualizados");
      onSaved();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível salvar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{part === "dados" ? "Editar dados pessoais" : "Editar dados profissionais"}</DialogTitle>
          <DialogDescription>{member.full_name}</DialogDescription>
        </DialogHeader>

        {part === "dados" ? (
          <div className="space-y-6">
            <Group title="Identificação">
              <Field label="Nome completo" className="sm:col-span-2">
                <Input value={p.full_name} onChange={(e) => setPf("full_name", e.target.value)} />
              </Field>
              <Field label="Data de nascimento"><Input type="date" value={p.birth_date} onChange={(e) => setPf("birth_date", e.target.value)} /></Field>
              <Field label="Gênero">
                <select className={SELECT_CLS} value={p.gender} onChange={(e) => setPf("gender", e.target.value)}>
                  <option value="">—</option>
                  {Object.entries(GENDER_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  {p.gender && !GENDER_LABEL[p.gender] && <option value={p.gender}>{p.gender}</option>}
                </select>
              </Field>
              <Field label="CPF"><Input inputMode="numeric" value={p.cpf} onChange={(e) => setPf("cpf", maskCPF(e.target.value))} placeholder="000.000.000-00" /></Field>
              <Field label="RG"><Input value={p.rg} onChange={(e) => setPf("rg", e.target.value)} /></Field>
              <Field label="Estado civil">
                <select className={SELECT_CLS} value={p.marital_status} onChange={(e) => setPf("marital_status", e.target.value)}>
                  <option value="">—</option>
                  {Object.entries(MARITAL_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  {p.marital_status && !MARITAL_LABEL[p.marital_status] && <option value={p.marital_status}>{p.marital_status}</option>}
                </select>
              </Field>
              <Field label="Nacionalidade"><Input value={p.nationality} onChange={(e) => setPf("nationality", e.target.value)} placeholder="Brasileira" /></Field>
              <Field label="Escolaridade">
                <select className={SELECT_CLS} value={p.education_level} onChange={(e) => setPf("education_level", e.target.value)}>
                  <option value="">—</option>
                  {EDUCATION_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                  {p.education_level && !EDUCATION_OPTIONS.includes(p.education_level) && <option value={p.education_level}>{p.education_level}</option>}
                </select>
              </Field>
              <Field label="Nome da mãe"><Input value={p.mother_name} onChange={(e) => setPf("mother_name", e.target.value)} /></Field>
              <Field label="Nome do pai"><Input value={p.father_name} onChange={(e) => setPf("father_name", e.target.value)} /></Field>
            </Group>

            <Group title="Contato">
              <Field label="Telefone"><Input inputMode="tel" value={p.phone} onChange={(e) => setPf("phone", maskPhone(e.target.value))} placeholder="(00) 00000-0000" /></Field>
              <Field label="WhatsApp" hint="Se ficar vazio, o botão de WhatsApp usa o telefone.">
                <Input inputMode="tel" value={p.whatsapp} onChange={(e) => setPf("whatsapp", maskPhone(e.target.value))} placeholder="(00) 00000-0000" />
              </Field>
              <Field
                label="E-mail"
                className="sm:col-span-2"
                hint={hasLogin
                  ? "É o login do Portal da Equipe. Para trocar, desvincule o login em Acesso e crie de novo com o e-mail novo."
                  : "Necessário para criar o login do Portal da Equipe."}
              >
                <Input type="email" value={p.email} disabled={hasLogin} onChange={(e) => setPf("email", e.target.value)} />
              </Field>
            </Group>

            <Group title="Endereço">
              <Field label="CEP" hint="Preenche rua, bairro e cidade.">
                <Input inputMode="numeric" value={p.zip_code} onChange={(e) => setPf("zip_code", maskCEP(e.target.value))} onBlur={(e) => void lookupCep(e.target.value)} placeholder="00000-000" />
              </Field>
              <Field label="Logradouro"><Input value={p.address_street} onChange={(e) => setPf("address_street", e.target.value)} /></Field>
              <Field label="Número"><Input value={p.address_number} onChange={(e) => setPf("address_number", e.target.value)} /></Field>
              <Field label="Complemento"><Input value={p.address_complement} onChange={(e) => setPf("address_complement", e.target.value)} /></Field>
              <Field label="Bairro"><Input value={p.address_neighborhood} onChange={(e) => setPf("address_neighborhood", e.target.value)} /></Field>
              <div className="grid grid-cols-[1fr_88px] gap-3">
                <Field label="Cidade"><Input value={p.city} onChange={(e) => setPf("city", e.target.value)} /></Field>
                <Field label="UF">
                  <select className={SELECT_CLS} value={p.state} onChange={(e) => setPf("state", e.target.value)}>
                    <option value="">—</option>
                    {UF.map((u) => <option key={u} value={u}>{u}</option>)}
                    {p.state && !UF.includes(p.state) && <option value={p.state}>{p.state}</option>}
                  </select>
                </Field>
              </div>
            </Group>

            <Group title="Contato de emergência">
              <Field label="Nome"><Input value={p.emergency_contact_name} onChange={(e) => setPf("emergency_contact_name", e.target.value)} /></Field>
              <Field label="Telefone"><Input inputMode="tel" value={p.emergency_contact_phone} onChange={(e) => setPf("emergency_contact_phone", maskPhone(e.target.value))} /></Field>
              <Field label="Parentesco" className="sm:col-span-2"><Input value={p.emergency_contact_relation} onChange={(e) => setPf("emergency_contact_relation", e.target.value)} placeholder="Mãe, cônjuge, irmão…" /></Field>
            </Group>

            <Group title="Observações internas">
              <Field label="Visível só para você" className="sm:col-span-2">
                <Textarea rows={3} value={p.notes} onChange={(e) => setPf("notes", e.target.value)} />
              </Field>
            </Group>
          </div>
        ) : (
          <div className="space-y-6">
            <Group title="Cargo e vínculo">
              <Field label="Cargo" hint="Define as permissões padrão do Portal da Equipe enquanto você não personalizar.">
                <select className={SELECT_CLS} value={w.role} onChange={(e) => setWf("role", e.target.value)}>
                  {ROLE_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
              <Field label="CREF / registro profissional"><Input value={w.professional_registry} onChange={(e) => setWf("professional_registry", e.target.value)} placeholder="CREF 000000-G/UF" /></Field>
              <Field label="Data de admissão"><Input type="date" value={w.admission_date} onChange={(e) => setWf("admission_date", e.target.value)} /></Field>
              <Field label="Data de desligamento" hint="Preenchida sozinha ao marcar como Desligado.">
                <Input type="date" value={w.termination_date} onChange={(e) => setWf("termination_date", e.target.value)} />
              </Field>
            </Group>

            <Group title="Documentos trabalhistas (holerite)">
              <Field label="PIS/PASEP/NIT"><Input inputMode="numeric" value={w.pis_pasep} onChange={(e) => setWf("pis_pasep", e.target.value.replace(/[^\d.\-]/g, "").slice(0, 20))} /></Field>
              <Field label="CBO" hint="Código Brasileiro de Ocupações do cargo (consulte com seu contador)."><Input value={w.cbo} onChange={(e) => setWf("cbo", e.target.value.slice(0, 10))} placeholder="0000-00" /></Field>
              <Field label="CTPS (número)"><Input value={w.ctps_number} onChange={(e) => setWf("ctps_number", e.target.value.slice(0, 20))} /></Field>
              <Field label="CTPS (série)"><Input value={w.ctps_series} onChange={(e) => setWf("ctps_series", e.target.value.slice(0, 10))} /></Field>
            </Group>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Modalidades que ensina</div>
              <div className="flex flex-wrap gap-2">
                {MODALITY_CATALOG.map((m) => {
                  const on = w.modalities.some((x) => normalizeModality(x) === m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleModality(m.id)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-sm font-medium transition",
                        on ? "border-red-600 bg-red-600 text-white shadow-sm" : "border-neutral-200 bg-white text-neutral-700 hover:border-red-200 hover:bg-red-50",
                      )}
                    >
                      {m.label}
                    </button>
                  );
                })}
                {customModalities.map((m) => (
                  <span key={m} className="inline-flex items-center gap-1 rounded-full border border-red-600 bg-red-600 py-1.5 pl-3 pr-1.5 text-sm font-medium text-white">
                    {modalityLabel(m)}
                    <button type="button" aria-label={`Remover ${modalityLabel(m)}`} onClick={() => setWf("modalities", w.modalities.filter((x) => x !== m))} className="rounded-full p-0.5 hover:bg-white/20">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="mt-2 flex gap-2 sm:max-w-sm">
                <Input
                  value={otherModality}
                  onChange={(e) => setOtherModality(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addOtherModality(); } }}
                  placeholder="Outra modalidade (ex.: Kung Fu)"
                />
                <Button type="button" variant="outline" onClick={addOtherModality} disabled={!otherModality.trim()}>
                  <Plus className="mr-1 h-4 w-4" /> Adicionar
                </Button>
              </div>
            </div>

            <Group title="Especialidades">
              <Field label="Especialidades" className="sm:col-span-2">
                <Input value={w.specialties} onChange={(e) => setWf("specialties", e.target.value)} placeholder="Turma kids, competição, defesa pessoal…" />
              </Field>
            </Group>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Graduação</div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Modalidade">
                  <select
                    className={SELECT_CLS}
                    value={beltModality}
                    onChange={(e) => { setBeltModality(e.target.value); setWf("belt_id", ""); setWf("belt_grade", 0); }}
                  >
                    <option value="">Sem graduação</option>
                    {beltModalitiesMine.length > 0 ? (
                      <>
                        <optgroup label="Modalidades que ensina">
                          {beltModalitiesMine.map((m) => <option key={m} value={m}>{modalityLabel(m)}</option>)}
                        </optgroup>
                        <optgroup label="Outras">
                          {beltModalitiesOther.map((m) => <option key={m} value={m}>{modalityLabel(m)}</option>)}
                        </optgroup>
                      </>
                    ) : (
                      beltModalities.map((m) => <option key={m} value={m}>{modalityLabel(m)}</option>)
                    )}
                  </select>
                </Field>
                <Field label="Faixa">
                  <select
                    className={SELECT_CLS}
                    value={w.belt_id}
                    disabled={!beltModality}
                    onChange={(e) => { setWf("belt_id", e.target.value); setWf("belt_grade", 0); }}
                  >
                    <option value="">{beltModality ? "Escolha a faixa" : "—"}</option>
                    {beltOptions.map((b) => <option key={b.id} value={b.id}>{formatBeltName(b.name, b.modality)}</option>)}
                  </select>
                </Field>
                <Field label={selBelt && degreeUnit(selBelt.modality) === "Dan" ? "Dan" : "Grau"}>
                  <select
                    className={SELECT_CLS}
                    value={String(w.belt_grade)}
                    disabled={!selBelt || maxDegrees === 0}
                    onChange={(e) => setWf("belt_grade", Number(e.target.value))}
                  >
                    {Array.from({ length: (maxDegrees || 0) + 1 }).map((_, d) => (
                      <option key={d} value={d}>{formatDegree(d, selBelt?.modality, selBelt?.name)}</option>
                    ))}
                  </select>
                </Field>
              </div>
              {selBelt ? (
                <div className="mt-3 flex flex-col gap-2 rounded-xl bg-neutral-50 p-3 sm:flex-row sm:items-center sm:gap-4">
                  <div className="w-full overflow-hidden sm:w-[240px] sm:shrink-0">
                    <BeltAuto belt={selBelt} degree={Number(w.belt_grade) || 0} className="w-full" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-neutral-900">{formatBeltFull(selBelt.name, selBelt.modality, Number(w.belt_grade) || 0)}</div>
                    <div className="text-[11px] uppercase tracking-wide text-neutral-500">{modalityLabel(selBelt.modality)}</div>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-neutral-500">
                  Escolha a modalidade, a faixa e o grau: as opções vêm de Modalidades e Faixas, com os graus que cada faixa permite.
                </p>
              )}
            </div>

            <Group title="Confederação / federação">
              <Field label="Entidade"><Input value={w.confederation_name} onChange={(e) => setWf("confederation_name", e.target.value)} placeholder="CBJJ, IBJJF, CBJ, IJF…" /></Field>
              <Field label="Número de registro"><Input value={w.confederation_number} onChange={(e) => setWf("confederation_number", e.target.value)} /></Field>
            </Group>

            <Group title="Apresentação">
              <Field label="Mini currículo" className="sm:col-span-2" hint="Resumo curto: títulos, tempo de prática, conquistas.">
                <Textarea rows={3} value={w.mini_resume} onChange={(e) => setWf("mini_resume", e.target.value)} />
              </Field>
              <Field label="Biografia" className="sm:col-span-2">
                <Textarea rows={4} value={w.biography} onChange={(e) => setWf("biography", e.target.value)} />
              </Field>
            </Group>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">{title}</div>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </div>
  );
}
