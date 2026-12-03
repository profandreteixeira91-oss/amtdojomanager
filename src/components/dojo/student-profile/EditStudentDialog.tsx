/**
 * Edição rápida dentro do perfil do aluno (sem sair da ficha): dados pessoais/contato/endereço/responsáveis ou a
 * ficha de saúde. Envia só os campos da parte editada — `saveDojoStudent` faz atualização parcial. Foto, faixas,
 * turmas e plano continuam no cadastro completo (tela Alunos).
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { saveDojoStudent } from "@/lib/dojo/dojo.functions";
import { maskCEP, maskCPF, maskPhone, onlyDigits } from "@/lib/br-masks";
import { Field, SELECT_CLS } from "./ui";

export type EditPart = "dados" | "saude";

export const GENDER_LABEL: Record<string, string> = {
  masculino: "Masculino", feminino: "Feminino", outro: "Outro", prefiro_nao_informar: "Prefiro não informar",
};
/** Cadastros antigos/importados gravaram o gênero em inglês. */
const GENDER_ALIAS: Record<string, string> = { male: "masculino", m: "masculino", female: "feminino", f: "feminino", other: "outro" };
export const genderLabel = (g?: string | null) => {
  const k = String(g ?? "").toLowerCase();
  return GENDER_LABEL[GENDER_ALIAS[k] ?? k] ?? g ?? null;
};
export const MARITAL_LABEL: Record<string, string> = {
  solteiro: "Solteiro(a)", casado: "Casado(a)", uniao_estavel: "União estável", divorciado: "Divorciado(a)", viuvo: "Viúvo(a)",
};
export const ACTIVITY_LABEL: Record<string, string> = {
  sedentario: "Sedentário", leve: "Leve (1-2x/semana)", moderado: "Moderado (3-4x/semana)", intenso: "Intenso (5+x/semana)",
};
export const HEALTH_FLAGS: Array<[string, string]> = [
  ["heart_issues", "Problemas cardíacos"], ["hypertension", "Hipertensão"], ["diabetes", "Diabetes"],
  ["asthma", "Asma / bronquite"], ["smoking", "Fumante"], ["alcohol", "Consumo de álcool"], ["pregnant", "Gestante"],
];
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const UF = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

const str = (v: unknown) => (v == null ? "" : typeof v === "object" ? "" : String(v));
const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

function personalFrom(s: any) {
  return {
    full_name: str(s.full_name), birth_date: str(s.birth_date).slice(0, 10),
    gender: GENDER_ALIAS[str(s.gender).toLowerCase()] ?? str(s.gender), cpf: maskCPF(str(s.cpf)),
    rg: str(s.rg), nationality: str(s.nationality), marital_status: str(s.marital_status), profession: str(s.profession),
    phone: maskPhone(str(s.phone)), email: str(s.email),
    zip: maskCEP(str(s.zip)), street: str(s.street), address_number: str(s.address_number), address_complement: str(s.address_complement),
    neighborhood: str(s.neighborhood), city: str(s.city), state: str(s.state).toUpperCase(),
    guardian_name: str(s.guardian_name), guardian_cpf: maskCPF(str(s.guardian_cpf)), guardian_rg: str(s.guardian_rg),
    guardian_phone: maskPhone(str(s.guardian_phone)),
    emergency_contact_name: str(s.emergency_contact_name), emergency_contact_phone: maskPhone(str(s.emergency_contact_phone)),
    emergency_contact_relationship: str(s.emergency_contact_relationship),
  };
}

function healthFrom(s: any) {
  const a = (s.anamnesis && typeof s.anamnesis === "object" ? s.anamnesis : {}) as Record<string, unknown>;
  return {
    blood_type: str(s.blood_type), health_insurance: str(s.health_insurance),
    has_medical_clearance: !!s.has_medical_clearance, medical_clearance_date: str(s.medical_clearance_date).slice(0, 10),
    health_card_number: str(a.health_card_number), doctor_contact: str(a.doctor_contact),
    weight: str(a.weight), height: str(a.height), physical_activity_level: str(a.physical_activity_level),
    medical_conditions: str(a.medical_conditions), medications: str(a.medications), allergies: str(a.allergies),
    surgeries: str(a.surgeries), injuries: str(a.injuries), objectives: str(a.objectives), other: str(a.other ?? a.restrictions),
    flags: Object.fromEntries(HEALTH_FLAGS.map(([k]) => [k, !!a[k]])) as Record<string, boolean>,
  };
}

export function EditStudentDialog({
  open, onOpenChange, part, student, onSaved,
}: {
  open: boolean; onOpenChange: (v: boolean) => void; part: EditPart; student: any; onSaved: () => void;
}) {
  const save = useServerFn(saveDojoStudent);
  const [p, setP] = useState(() => personalFrom(student));
  const [h, setH] = useState(() => healthFrom(student));
  const [busy, setBusy] = useState(false);

  // Recarrega só ao abrir: um refetch em segundo plano não pode apagar o que está sendo digitado.
  useEffect(() => {
    if (!open) return;
    setP(personalFrom(student));
    setH(healthFrom(student));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const setPf = (k: keyof typeof p, v: string) => setP((x) => ({ ...x, [k]: v }));
  const setHf = (k: keyof typeof h, v: string | boolean) => setH((x) => ({ ...x, [k]: v }));

  async function submit() {
    setBusy(true);
    try {
      if (part === "dados") {
        if (!p.full_name.trim()) throw new Error("Informe o nome do aluno.");
        if (p.cpf && onlyDigits(p.cpf).length !== 11) throw new Error("CPF incompleto.");
        if (p.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) throw new Error("E-mail inválido.");
        await save({
          data: {
            id: student.id,
            full_name: p.full_name.trim(),
            birth_date: orNull(p.birth_date), gender: orNull(p.gender), cpf: orNull(p.cpf), rg: orNull(p.rg),
            nationality: orNull(p.nationality), marital_status: orNull(p.marital_status), profession: orNull(p.profession),
            phone: orNull(p.phone), email: p.email.trim() === "" ? null : p.email.trim(),
            zip: orNull(p.zip), street: orNull(p.street), address_number: orNull(p.address_number),
            address_complement: orNull(p.address_complement), neighborhood: orNull(p.neighborhood), city: orNull(p.city),
            state: orNull(p.state.slice(0, 2)),
            guardian_name: orNull(p.guardian_name), guardian_cpf: orNull(p.guardian_cpf), guardian_rg: orNull(p.guardian_rg),
            guardian_phone: orNull(p.guardian_phone),
            emergency_contact_name: orNull(p.emergency_contact_name), emergency_contact_phone: orNull(p.emergency_contact_phone),
            emergency_contact_relationship: orNull(p.emergency_contact_relationship),
          },
        });
      } else {
        const prev = (student.anamnesis && typeof student.anamnesis === "object" ? student.anamnesis : {}) as Record<string, unknown>;
        const anamnesis: Record<string, unknown> = {
          ...prev,
          health_card_number: h.health_card_number.trim(), doctor_contact: h.doctor_contact.trim(),
          weight: h.weight.trim(), height: h.height.trim(), physical_activity_level: h.physical_activity_level,
          medical_conditions: h.medical_conditions, medications: h.medications, allergies: h.allergies,
          surgeries: h.surgeries, injuries: h.injuries, objectives: h.objectives, other: h.other,
          ...h.flags,
        };
        // "restrictions" era o nome antigo do campo livre; o texto agora fica em "other".
        if ("restrictions" in anamnesis) delete anamnesis.restrictions;
        await save({
          data: {
            id: student.id,
            full_name: student.full_name,
            blood_type: orNull(h.blood_type), health_insurance: orNull(h.health_insurance),
            has_medical_clearance: h.has_medical_clearance,
            medical_clearance_date: h.has_medical_clearance ? orNull(h.medical_clearance_date) : null,
            anamnesis,
          },
        });
      }
      toast.success(part === "dados" ? "Dados atualizados" : "Ficha de saúde atualizada");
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
          <DialogTitle>{part === "dados" ? "Editar dados do aluno" : "Editar ficha de saúde"}</DialogTitle>
          <DialogDescription>{student.full_name}</DialogDescription>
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
                </select>
              </Field>
              <Field label="CPF"><Input inputMode="numeric" value={p.cpf} onChange={(e) => setPf("cpf", maskCPF(e.target.value))} placeholder="000.000.000-00" /></Field>
              <Field label="RG"><Input value={p.rg} onChange={(e) => setPf("rg", e.target.value)} /></Field>
              <Field label="Nacionalidade"><Input value={p.nationality} onChange={(e) => setPf("nationality", e.target.value)} /></Field>
              <Field label="Estado civil">
                <select className={SELECT_CLS} value={p.marital_status} onChange={(e) => setPf("marital_status", e.target.value)}>
                  <option value="">—</option>
                  {Object.entries(MARITAL_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
              <Field label="Profissão" className="sm:col-span-2"><Input value={p.profession} onChange={(e) => setPf("profession", e.target.value)} /></Field>
            </Group>

            <Group title="Contato">
              <Field label="Telefone / WhatsApp"><Input inputMode="tel" value={p.phone} onChange={(e) => setPf("phone", maskPhone(e.target.value))} placeholder="(00) 00000-0000" /></Field>
              <Field label="E-mail" hint="Também é o login do aluno no app."><Input type="email" value={p.email} onChange={(e) => setPf("email", e.target.value)} /></Field>
            </Group>

            <Group title="Endereço">
              <Field label="CEP"><Input inputMode="numeric" value={p.zip} onChange={(e) => setPf("zip", maskCEP(e.target.value))} placeholder="00000-000" /></Field>
              <Field label="Logradouro"><Input value={p.street} onChange={(e) => setPf("street", e.target.value)} /></Field>
              <Field label="Número"><Input value={p.address_number} onChange={(e) => setPf("address_number", e.target.value)} /></Field>
              <Field label="Complemento"><Input value={p.address_complement} onChange={(e) => setPf("address_complement", e.target.value)} /></Field>
              <Field label="Bairro"><Input value={p.neighborhood} onChange={(e) => setPf("neighborhood", e.target.value)} /></Field>
              <div className="grid grid-cols-[1fr_88px] gap-3">
                <Field label="Cidade"><Input value={p.city} onChange={(e) => setPf("city", e.target.value)} /></Field>
                <Field label="UF">
                  <select className={SELECT_CLS} value={p.state} onChange={(e) => setPf("state", e.target.value)}>
                    <option value="">—</option>
                    {UF.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </Field>
              </div>
            </Group>

            <Group title="Responsável e emergência">
              <Field label="Responsável"><Input value={p.guardian_name} onChange={(e) => setPf("guardian_name", e.target.value)} /></Field>
              <Field label="Telefone do responsável"><Input inputMode="tel" value={p.guardian_phone} onChange={(e) => setPf("guardian_phone", maskPhone(e.target.value))} /></Field>
              <Field label="CPF do responsável"><Input inputMode="numeric" value={p.guardian_cpf} onChange={(e) => setPf("guardian_cpf", maskCPF(e.target.value))} /></Field>
              <Field label="RG do responsável"><Input value={p.guardian_rg} onChange={(e) => setPf("guardian_rg", e.target.value)} /></Field>
              <Field label="Contato de emergência"><Input value={p.emergency_contact_name} onChange={(e) => setPf("emergency_contact_name", e.target.value)} /></Field>
              <Field label="Telefone de emergência"><Input inputMode="tel" value={p.emergency_contact_phone} onChange={(e) => setPf("emergency_contact_phone", maskPhone(e.target.value))} /></Field>
              <Field label="Parentesco" className="sm:col-span-2"><Input value={p.emergency_contact_relationship} onChange={(e) => setPf("emergency_contact_relationship", e.target.value)} /></Field>
            </Group>
          </div>
        ) : (
          <div className="space-y-6">
            <Group title="Saúde básica">
              <Field label="Tipo sanguíneo">
                <select className={SELECT_CLS} value={h.blood_type} onChange={(e) => setHf("blood_type", e.target.value)}>
                  <option value="">—</option>
                  {BLOOD.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </Field>
              <Field label="Plano de saúde"><Input value={h.health_insurance} onChange={(e) => setHf("health_insurance", e.target.value)} /></Field>
              <Field label="Nº da carteirinha"><Input value={h.health_card_number} onChange={(e) => setHf("health_card_number", e.target.value)} /></Field>
              <Field label="Contato médico"><Input value={h.doctor_contact} onChange={(e) => setHf("doctor_contact", e.target.value)} /></Field>
              <Field label="Peso (kg)"><Input inputMode="decimal" value={h.weight} onChange={(e) => setHf("weight", e.target.value)} /></Field>
              <Field label="Altura (m)"><Input inputMode="decimal" value={h.height} onChange={(e) => setHf("height", e.target.value)} placeholder="1,75" /></Field>
            </Group>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Condições</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {HEALTH_FLAGS.map(([k, l]) => (
                  <label key={k} className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-sm hover:bg-neutral-50">
                    <Checkbox checked={!!h.flags[k]} onCheckedChange={(v) => setH((x) => ({ ...x, flags: { ...x.flags, [k]: v === true } }))} />
                    {l}
                  </label>
                ))}
              </div>
            </div>

            <Group title="Histórico clínico">
              <Field label="Doenças / condições"><Textarea rows={2} value={h.medical_conditions} onChange={(e) => setHf("medical_conditions", e.target.value)} /></Field>
              <Field label="Medicações"><Textarea rows={2} value={h.medications} onChange={(e) => setHf("medications", e.target.value)} /></Field>
              <Field label="Alergias"><Textarea rows={2} value={h.allergies} onChange={(e) => setHf("allergies", e.target.value)} /></Field>
              <Field label="Cirurgias"><Textarea rows={2} value={h.surgeries} onChange={(e) => setHf("surgeries", e.target.value)} /></Field>
              <Field label="Lesões anteriores"><Textarea rows={2} value={h.injuries} onChange={(e) => setHf("injuries", e.target.value)} /></Field>
              <Field label="Nível de atividade física">
                <select className={SELECT_CLS} value={h.physical_activity_level} onChange={(e) => setHf("physical_activity_level", e.target.value)}>
                  <option value="">—</option>
                  {Object.entries(ACTIVITY_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
              <Field label="Objetivos com a prática"><Input value={h.objectives} onChange={(e) => setHf("objectives", e.target.value)} /></Field>
              <Field label="Restrições e outras observações"><Textarea rows={2} value={h.other} onChange={(e) => setHf("other", e.target.value)} /></Field>
            </Group>

            <Group title="Liberação médica">
              <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
                <Checkbox checked={h.has_medical_clearance} onCheckedChange={(v) => setHf("has_medical_clearance", v === true)} />
                Possui liberação médica para atividade física
              </label>
              <Field label="Data da liberação">
                <Input type="date" value={h.medical_clearance_date} disabled={!h.has_medical_clearance} onChange={(e) => setHf("medical_clearance_date", e.target.value)} />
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

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">{title}</div>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </div>
  );
}
