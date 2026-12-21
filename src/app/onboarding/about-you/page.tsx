"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import { ArrowRight, Loader2 } from "lucide-react";
import { OnboardingGuard } from "@/components/onboarding/onboarding-guard";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { fadeUpItem, staggerContainer } from "@/components/onboarding/onboarding-motion";
import {
  onboardingProfileFormSchema,
  type ActiveOnboardingStateResponse,
  type OnboardingProfileFormInput,
} from "@/lib/schemas/onboarding";
import {
  useCities,
  useCountries,
  useSaveOnboardingProfile,
  useStates,
} from "@/services/onboarding";

const INPUT_CLASS =
  "h-11 w-full rounded-[10px] border border-[#D8DCE3] bg-white px-3.5 text-[14.5px] text-[#111827] placeholder:text-[#9CA3AF] shadow-[0_1px_2px_rgba(16,24,40,0.04)] focus:outline-none focus:border-[#5B3FF5] focus:ring-[3px] focus:ring-[#5B3FF5]/15 transition-all disabled:bg-[#F9FAFB] disabled:text-[#9CA3AF]";

export default function OnboardingAboutYouPage() {
  return (
    <OnboardingShell step={1}>
      <OnboardingGuard expectedStep="profile">
        {(state) => <AboutYouForm initialState={state} />}
      </OnboardingGuard>
    </OnboardingShell>
  );
}

function AboutYouForm({ initialState }: { initialState: ActiveOnboardingStateResponse }) {
  const router = useRouter();
  const saveProfile = useSaveOnboardingProfile();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useForm<OnboardingProfileFormInput>({
    resolver: zodResolver(onboardingProfileFormSchema),
    defaultValues: {
      designation: initialState.user.designation ?? "",
      phone_number: initialState.user.phone_number ?? "",
      alternate_phone_number: initialState.user.alternate_phone_number ?? "",
      country_id: initialState.user.country_id ?? "",
      state_id: initialState.user.state_id ?? "",
      city_id: initialState.user.city_id ?? "",
    },
  });

  const {
    register,
    setValue,
    control,
    formState: { errors },
  } = form;

  const selectedCountry = useWatch({ control, name: "country_id" }) || "";
  const selectedState = useWatch({ control, name: "state_id" }) || "";

  const { data: countries = [], isLoading: loadingCountries } = useCountries();
  const { data: states = [], isLoading: loadingStates } = useStates(selectedCountry);
  const { data: cities = [], isLoading: loadingCities } = useCities(selectedState);

  const handleSubmit = async (values: OnboardingProfileFormInput) => {
    setErrorMsg(null);
    try {
      await saveProfile.mutateAsync({ ...values, skip: false });
      router.push("/onboarding/focus");
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Could not save your details.");
    }
  };

  const handleSkip = async () => {
    setErrorMsg(null);
    try {
      await saveProfile.mutateAsync({ skip: true });
      router.push("/onboarding/focus");
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Could not continue right now.");
    }
  };

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="w-full max-w-[520px] flex flex-col"
    >
      <motion.div variants={fadeUpItem} className="text-center">
        <h1 className="text-[30px] font-bold tracking-[-0.025em] text-[#111827] leading-tight">
          Tell us about you
        </h1>
        <p className="mt-2 text-[15px] text-[#6B7280]">
          Optional details for{" "}
          <span className="font-medium text-[#374151]">
            {initialState.partner?.name || "your workspace"}
          </span>
          . You can always update these later.
        </p>
      </motion.div>

      <FormProvider {...form}>
        <motion.form
          variants={fadeUpItem}
          onSubmit={form.handleSubmit(handleSubmit)}
          className="mt-8 w-full space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-6 shadow-[0_8px_28px_-16px_rgba(17,24,39,0.12)]"
          noValidate
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="profile-designation" className="text-[13px] font-medium text-[#374151]">
              Role or job title
            </label>
            <input
              id="profile-designation"
              type="text"
              placeholder="Head of Operations"
              className={INPUT_CLASS}
              {...register("designation")}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-phone" className="text-[13px] font-medium text-[#374151]">
                Phone number
              </label>
              <input
                id="profile-phone"
                type="tel"
                placeholder="+919876543210"
                aria-invalid={errors.phone_number ? true : undefined}
                className={INPUT_CLASS}
                {...register("phone_number")}
              />
              {errors.phone_number && (
                <p role="alert" className="text-[12px] text-red-600">
                  {errors.phone_number.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-alt-phone" className="text-[13px] font-medium text-[#374151]">
                Alternate phone
              </label>
              <input
                id="profile-alt-phone"
                type="tel"
                placeholder="+919876543211"
                aria-invalid={errors.alternate_phone_number ? true : undefined}
                className={INPUT_CLASS}
                {...register("alternate_phone_number")}
              />
              {errors.alternate_phone_number && (
                <p role="alert" className="text-[12px] text-red-600">
                  {errors.alternate_phone_number.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-country" className="text-[13px] font-medium text-[#374151]">
                Country
              </label>
              <select
                id="profile-country"
                className={INPUT_CLASS}
                disabled={loadingCountries}
                {...register("country_id", {
                  onChange: () => {
                    setValue("state_id", "");
                    setValue("city_id", "");
                  },
                })}
              >
                <option value="">{loadingCountries ? "Loading..." : "Select"}</option>
                {countries.map((country) => (
                  <option key={country.id} value={country.id}>
                    {country.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-state" className="text-[13px] font-medium text-[#374151]">
                State
              </label>
              <select
                id="profile-state"
                className={INPUT_CLASS}
                disabled={!selectedCountry || loadingStates}
                {...register("state_id", {
                  onChange: () => {
                    setValue("city_id", "");
                  },
                })}
              >
                <option value="">{loadingStates ? "Loading..." : "Select"}</option>
                {states.map((state) => (
                  <option key={state.id} value={state.id}>
                    {state.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-city" className="text-[13px] font-medium text-[#374151]">
                City
              </label>
              <select
                id="profile-city"
                className={INPUT_CLASS}
                disabled={!selectedState || loadingCities}
                {...register("city_id")}
              >
                <option value="">{loadingCities ? "Loading..." : "Select"}</option>
                {cities.map((city) => (
                  <option key={city.id} value={city.id}>
                    {city.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
            >
              {errorMsg}
            </p>
          )}

          <div className="pt-2 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => void handleSkip()}
              disabled={saveProfile.isPending}
              className="h-11 px-2 text-[14.5px] font-medium text-[#6B7280] hover:text-[#111827] disabled:opacity-50 transition-colors"
            >
              Skip for now
            </button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="submit"
              disabled={saveProfile.isPending}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-[10px] bg-[#5B3FF5] px-5 text-[14.5px] font-medium text-white shadow-[0_4px_12px_-2px_rgba(91,63,245,0.45)] hover:bg-[#4D33DC] disabled:opacity-55 transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5B3FF5]/30"
            >
              {saveProfile.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <>
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </motion.button>
          </div>
        </motion.form>
      </FormProvider>
    </motion.div>
  );
}
