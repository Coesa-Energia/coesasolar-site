"use client";

import { useState, useEffect, useId, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { COESA_COMPANY } from "@/lib/coesa-company";
import { CONCESSIONARIAS_ATENDIDAS } from "@/lib/concessionarias-atendidas";
import { toast } from "sonner";
import { ThankYouModal } from "./ThankYouModal";
import { formatLeadBill, formatLeadBillInput, parseLeadBill, trackLeadEvent, type LeadPrefill } from "@/lib/lead-funnel";
import { trackGeneratedLead, trackSimulationStart } from "@/lib/analytics-events";
import { formatarWhatsapp } from "@/lib/carreiras/form-utils";

const minimumBillMessage = "Conta mínima de R$ 300,00 por mês";

export const simulationFormSchema = z.object({
  nome: z.string().min(2, "Nome deve ter pelo menos 2 caracteres"),
  telefone: z.string().refine((value) => /^\d{10,11}$/.test(value.replace(/\D/g, "")), "Telefone inválido"),
  email: z.string().email("E-mail inválido"),
  valorConta: z.string().min(1, "Informe o valor da conta").refine((value) => parseLeadBill(value) >= 300, minimumBillMessage),
  concessionaria: z.string({ required_error: "Selecione a concessionária" }).refine(
    (value) => CONCESSIONARIAS_ATENDIDAS.some((nome) => nome === value),
    "Selecione a concessionária",
  ),
});

const whatsappMessage = "Olá! Tentei fazer a simulação no site da COESA e deu erro. Pode me ajudar?";
const whatsappUrl = `https://wa.me/${COESA_COMPANY.whatsapp}?text=${encodeURIComponent(whatsappMessage)}`;
const submitErrorMessage = "Não conseguimos enviar sua simulação agora. Fale com a gente no WhatsApp.";

type FormData = z.infer<typeof simulationFormSchema>;

export function SimulationForm({ compact = false, prefill, source = "inline_form" }: { compact?: boolean; prefill?: LeadPrefill; source?: string } = {}) {
  const formId = useId();
  const started = useRef(false);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  const [showThankYou, setShowThankYou] = useState(false);
  const [submittedName, setSubmittedName] = useState("");
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(simulationFormSchema),
  });

  const concessionariaValue = watch("concessionaria");

  const errorProps = (field: keyof FormData) => ({
    "aria-invalid": Boolean(errors[field]),
    "aria-describedby": errors[field] ? `${formId}-${field}-erro` : undefined,
  });

  const setMaskedValue = (field: "telefone" | "valorConta", value: string) =>
    setValue(field, value, { shouldValidate: Boolean(errors[field]) });

  useEffect(() => {
    if (prefill?.telefone) setValue("telefone", formatarWhatsapp(prefill.telefone));
    if (prefill?.valorConta) setValue("valorConta", prefill.valorConta);
  }, [prefill, setValue]);

  const onSubmit = async (data: FormData) => {
    setIsSubmitting(true);
    
    try {
      const website = honeypotRef.current?.value ?? "";
      const response = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, website }),
      });
      const result = await response.json();
      if (!response.ok || result?.success !== true) {
        setSubmitError(true);
        trackLeadEvent("lead_submit_error", source);
        toast.error(submitErrorMessage);
        return;
      }

      if (!website.trim()) trackGeneratedLead(source, data.concessionaria);
      setSubmittedName(data.nome);
      setShowThankYou(true);
      
      // Reset form
      setValue("nome", "");
      setValue("telefone", "");
      setValue("email", "");
      setValue("valorConta", "");
      setValue("concessionaria", "");
      
    } catch {
      setSubmitError(true);
      trackLeadEvent("lead_submit_error", source);
      toast.error(submitErrorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ y: 20 }}
      whileInView={{ y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6, delay: 0.2 }}
      className={compact ? "bg-[#17251c] p-6 text-white sm:p-8" : "bg-black p-8 text-white lg:p-10"}
    >
      <div className={compact ? "mb-5" : "mb-8"}>
        <h3 
          className="text-2xl lg:text-3xl font-medium mb-3"
          style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
        >
          Simule sua economia
        </h3>
        <p className="text-white/60 text-sm">
          Descubra quanto você pode economizar
        </p>
      </div>

      <form
        onFocusCapture={() => {
          if (started.current) return;
          started.current = true;
          trackLeadEvent("lead_form_start", source);
          trackSimulationStart(source);
        }}
        onSubmit={(event) => {
          setSubmitError(false);
          return handleSubmit(onSubmit, (invalid) => trackLeadEvent("lead_validation_error", source, Object.keys(invalid).sort()))(event);
        }}
        className={compact ? "grid gap-4 sm:grid-cols-2" : "space-y-5"}
      >
        <div className="space-y-2">
          <Label htmlFor={`${formId}-nome`} className="text-white/80 text-sm">Nome completo</Label>
          <Input
            id={`${formId}-nome`}
            placeholder="Seu nome"
            {...register("nome")}
            {...errorProps("nome")}
            className={`bg-white/10 border-white/20 text-white placeholder:text-white/40 focus:border-white rounded-sm h-12 ${
              errors.nome ? "border-red-500" : ""
            }`}
          />
          {errors.nome && (
            <p id={`${formId}-nome-erro`} className="text-sm text-red-400">{errors.nome.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${formId}-telefone`} className="text-white/80 text-sm">Telefone (WhatsApp)</Label>
          <Input
            id={`${formId}-telefone`}
            placeholder="(00) 00000-0000"
            {...register("telefone")}
            {...errorProps("telefone")}
            onChange={(e) => {
              const formatted = formatarWhatsapp(e.target.value);
              setMaskedValue("telefone", formatted);
            }}
            className={`bg-white/10 border-white/20 text-white placeholder:text-white/40 focus:border-white rounded-sm h-12 ${
              errors.telefone ? "border-red-500" : ""
            }`}
          />
          {errors.telefone && (
            <p id={`${formId}-telefone-erro`} className="text-sm text-red-400">{errors.telefone.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${formId}-email`} className="text-white/80 text-sm">E-mail</Label>
          <Input
            id={`${formId}-email`}
            type="email"
            placeholder="seu@email.com"
            {...register("email")}
            {...errorProps("email")}
            className={`bg-white/10 border-white/20 text-white placeholder:text-white/40 focus:border-white rounded-sm h-12 ${
              errors.email ? "border-red-500" : ""
            }`}
          />
          {errors.email && (
            <p id={`${formId}-email-erro`} className="text-sm text-red-400">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${formId}-valorConta`} className="text-white/80 text-sm">Valor médio da conta</Label>
          <Input
            id={`${formId}-valorConta`}
            placeholder="R$ 0,00"
            {...register("valorConta")}
            onChange={(e) => {
              const formatted = formatLeadBillInput(e.target.value);
              setMaskedValue("valorConta", formatted);
            }}
            onBlur={(event) => setMaskedValue("valorConta", formatLeadBill(event.target.value))}
            aria-invalid={Boolean(errors.valorConta)}
            aria-describedby={`${formId}-valorConta-ajuda`}
            className={`bg-white/10 border-white/20 text-white placeholder:text-white/40 focus:border-white rounded-sm h-12 ${
              errors.valorConta ? "border-red-500" : ""
            }`}
          />
          <p id={`${formId}-valorConta-ajuda`} className={`text-sm ${errors.valorConta ? "text-red-400" : "text-white/60"}`}>
            {errors.valorConta?.message ?? minimumBillMessage}
          </p>
        </div>

        <div className={`space-y-2 ${compact ? "sm:col-span-2" : ""}`}>
          <Label htmlFor={`${formId}-concessionaria`} className="text-white/80 text-sm">Concessionária</Label>
          <Select
            value={concessionariaValue}
            onValueChange={(value) => setValue("concessionaria", value, { shouldValidate: true })}
          >
            <SelectTrigger 
              id={`${formId}-concessionaria`}
              {...errorProps("concessionaria")}
              className={`bg-white/10 border-white/20 text-white rounded-sm h-12 ${
                errors.concessionaria ? "border-red-500" : ""
              }`}
            >
              <SelectValue placeholder="Selecione" />
            </SelectTrigger>
            <SelectContent className="bg-neutral-900 border-white/20">
              {CONCESSIONARIAS_ATENDIDAS.map((nome) => (
                <SelectItem key={nome} value={nome} className="text-white hover:bg-white/10">
                  {nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.concessionaria && (
            <p id={`${formId}-concessionaria-erro`} className="text-sm text-red-400">{errors.concessionaria.message}</p>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          disabled={isSubmitting}
          className={`h-14 w-full rounded-sm bg-white font-medium text-black hover:bg-white/90 ${compact ? "sm:col-span-2" : "mt-6"}`}
        >
          {isSubmitting ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <>
              Simular Economia
              <ArrowRight className="w-5 h-5 ml-2" />
            </>
          )}
        </Button>

        {submitError && (
          <div className={`space-y-3 rounded-sm border border-red-400/40 bg-white/10 p-4 ${compact ? "sm:col-span-2" : ""}`}>
            <p role="alert" className="text-sm text-white">
              Não conseguimos enviar sua simulação agora. Fale com a gente no WhatsApp que a equipe continua o atendimento.
            </p>
            <Button asChild className="rounded-sm bg-white text-black hover:bg-white/90">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackLeadEvent("lead_error_whatsapp_click", source)}
              >
                Falar no WhatsApp
                <span className="sr-only">(abre em nova aba)</span>
              </a>
            </Button>
          </div>
        )}

        <p className={`pt-2 text-center text-xs text-white/40 ${compact ? "sm:col-span-2" : ""}`}>
          A COESA entrará em contato por WhatsApp ou e-mail
        </p>
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor={`${formId}-website`}>Website</label>
          <input ref={honeypotRef} id={`${formId}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
      </form>

      {/* Thank You Modal */}
      <ThankYouModal
        isOpen={showThankYou}
        onClose={() => setShowThankYou(false)}
        clienteNome={submittedName}
      />
    </motion.div>
  );
}
