"use client";

import React, { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { loginApi } from "@/lib/api-client";
import { getDefaultRouteForRoles } from "@/lib/navigation";
import { BrandLogo, BrandLogoMark } from "@/components/brand-logo";

gsap.registerPlugin(useGSAP);

const ROLES = [
  {
    u: "banthuoc",
    label: "Bán thuốc",
    icon: "medication",
    image: "/pharmacy-consult.jpg",
    slideTag: "Nhà thuốc Minh Đức",
    slideTitle: "Quầy bán thuốc",
  },
  {
    u: "thukho",
    label: "Thủ kho",
    icon: "inventory_2",
    image: "/pharmacy-storage.jpg",
    slideTag: "Nhà thuốc Minh Đức",
    slideTitle: "Kho dược",
  },
  {
    u: "quanly",
    label: "Quản lý",
    icon: "domain_verification",
    image: "/pharmacy-hero.jpg",
    slideTag: "Nhà thuốc Minh Đức",
    slideTitle: "Quản lý nhà thuốc",
  },
] as const;

export default function LoginPage() {
  const router = useRouter();
  const containerRef = useRef<HTMLElement | null>(null);
  const progressTweenRef = useRef<gsap.core.Tween | null>(null);
  const prevIdxRef = useRef<number>(0);

  const [activeIdx, setActiveIdx] = useState(0);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Initial Entrance Animation (Clean Minimalist)
  const { contextSafe } = useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        {
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const { reduceMotion } = context.conditions ?? {};
          if (reduceMotion) return;

          const tl = gsap.timeline({
            defaults: { ease: "power3.out" },
          });

          tl.addLabel("enter", 0)
            .from(
              ".gsap-shell",
              {
                y: 22,
                autoAlpha: 0,
                scale: 0.985,
                duration: 0.85,
              },
              "enter"
            )
            .from(
              ".gsap-right-item",
              {
                y: 16,
                autoAlpha: 0,
                stagger: 0.06,
                duration: 0.6,
              },
              "enter+=0.15"
            );
        }
      );
    },
    { scope: containerRef }
  );

  // Smooth Fade + Slide Image Transition & Caption Transition on Slide Change
  useGSAP(
    () => {
      const prevIdx = prevIdxRef.current;
      const isInitial = prevIdx === activeIdx;

      // Crossfade + subtle slide/scale transition across the 3 gallery images
      ROLES.forEach((_, idx) => {
        const selector = `.gsap-slide-img-${idx}`;
        if (idx === activeIdx) {
          gsap.fromTo(
            selector,
            {
              autoAlpha: isInitial ? 1 : 0,
              scale: 1.07,
              xPercent: isInitial ? 0 : 2.5,
            },
            {
              autoAlpha: 1,
              scale: 1,
              xPercent: 0,
              duration: 1.15,
              ease: "power3.out",
              overwrite: "auto",
            }
          );
        } else {
          gsap.to(selector, {
            autoAlpha: 0,
            scale: 1.03,
            xPercent: -1.5,
            duration: 0.85,
            ease: "power2.out",
            overwrite: "auto",
          });
        }
      });

      // Smooth fade/slide for the minimal glassmorphic caption text
      gsap.fromTo(
        ".gsap-caption-content",
        { y: 12, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.55,
          ease: "power3.out",
          overwrite: "auto",
        }
      );

      // Auto-advance timer via smooth GSAP scaleX progress bar
      gsap.set(".gsap-dot-fill", {
        scaleX: 0,
        transformOrigin: "left center",
      });
      progressTweenRef.current?.kill();
      progressTweenRef.current = gsap.to(`.gsap-dot-fill-${activeIdx}`, {
        scaleX: 1,
        duration: 6,
        ease: "none",
        onComplete: () => {
          setActiveIdx((prev) => (prev + 1) % ROLES.length);
        },
      });

      prevIdxRef.current = activeIdx;

      return () => {
        progressTweenRef.current?.kill();
      };
    },
    { dependencies: [activeIdx], scope: containerRef }
  );

  const handleSelectRole = contextSafe((idx: number) => {
    const selected = ROLES[idx];
    setActiveIdx(idx);
    setUsername(selected.u);
    setPassword("Password@123");
    setErrorMsg(null);

    gsap.fromTo(
      ".gsap-field-group",
      { y: 3, opacity: 0.82 },
      { y: 0, opacity: 1, duration: 0.3, ease: "power2.out", overwrite: "auto" }
    );
  });

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await loginApi(username, password);
      router.push(getDefaultRouteForRoles(res.data.user.roles));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Đăng nhập không thành công."
      );
    } finally {
      setLoading(false);
    }
  }

  const currentSlide = ROLES[activeIdx];

  return (
    <main
      ref={containerRef}
      className="relative min-h-screen w-full flex items-center justify-center p-4 sm:p-6 lg:p-10 overflow-hidden"
      style={{
        background:
          "radial-gradient(circle at 15% 20%, rgba(188, 227, 234, 0.75) 0%, transparent 45%), radial-gradient(circle at 85% 80%, rgba(212, 238, 184, 0.65) 0%, transparent 45%), linear-gradient(135deg, #f6fafa 0%, #dce8eb 100%)",
      }}
    >
      {/* Subtle Ambient Glass Orbs in Backdrop */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#086880]/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-[#80c040]/15 blur-3xl" />

      {/* Main 2-Column Clean Minimalist / Light Glassmorphism Shell */}
      <div
        style={{ willChange: "transform, opacity" }}
        className="gsap-shell relative z-10 w-full max-w-[1060px] min-h-[620px] rounded-[28px] bg-white/85 backdrop-blur-2xl border border-white/95 shadow-[0_24px_60px_-15px_rgba(0,72,96,0.14)] p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4"
      >
        {/* =================================================================
            LEFT COLUMN (7 cols): Pure Brand & Pharmacy Space Showcase
            ================================================================= */}
        <section className="relative hidden lg:flex lg:col-span-7 rounded-[22px] overflow-hidden flex-col justify-between p-8 bg-[#004860]">
          {/* 3 Layered Pharmacy Space Photographs with GSAP Crossfade & Slide */}
          {ROLES.map((slide, idx) => (
            <img
              key={slide.u}
              src={slide.image}
              alt={slide.slideTitle}
              style={{ willChange: "transform, opacity" }}
              className={`gsap-slide-img-${idx} absolute inset-0 w-full h-full object-cover object-center pointer-events-none ${
                idx === 0 ? "opacity-100" : "opacity-0"
              }`}
            />
          ))}

          {/* Contrast-Optimized Soft Gradient Overlay */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "linear-gradient(180deg, rgba(0, 56, 75, 0.38) 0%, rgba(0, 72, 96, 0.06) 48%, rgba(0, 46, 62, 0.82) 100%)",
            }}
          />

          {/* Top Minimal Brand Pill (Light Glassmorphism) */}
          <div className="relative z-10 flex items-center justify-between">
            <div className="inline-flex items-center gap-2.5 pl-2 pr-4 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-white text-[#004860] shadow-sm">
              <BrandLogoMark size={30} />
              <div className="flex flex-col leading-none">
                <span className="text-[9.5px] font-extrabold uppercase tracking-[0.05em] text-[#72B636]">
                  NHÀ THUỐC
                </span>
                <span className="text-[13.5px] font-black uppercase tracking-[0.02em] text-[#004860] mt-0.5">
                  MINH ĐỨC
                </span>
              </div>
            </div>

            <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white text-[11.5px] font-medium">
              TP. Hồ Chí Minh
            </span>
          </div>

          {/* Bottom Glassmorphic Brand Caption & Slide Indicators */}
          <div className="relative z-10 rounded-2xl bg-white/15 backdrop-blur-xl border border-white/25 px-5 py-4 text-white shadow-lg flex items-center justify-between gap-4">
            <div className="gsap-caption-content">
              <span className="block text-[11.5px] font-medium text-[#b5e878]">
                {currentSlide.slideTag} • TP. Hồ Chí Minh
              </span>
              <h2 className="text-[17px] font-semibold tracking-tight text-white leading-snug mt-0.5">
                {currentSlide.slideTitle}
              </h2>
            </div>

            {/* Minimalist Slide Progress Dots */}
            <div className="flex items-center gap-2 shrink-0">
              {ROLES.map((item, idx) => {
                const isCurrent = idx === activeIdx;
                return (
                  <button
                    key={item.u}
                    type="button"
                    onClick={() => handleSelectRole(idx)}
                    aria-label={item.label}
                    className={`relative h-1.5 rounded-full overflow-hidden transition-all duration-300 cursor-pointer ${
                      isCurrent
                        ? "w-12 bg-white/30"
                        : "w-6 bg-white/25 hover:bg-white/45"
                    }`}
                  >
                    <span
                      style={{ willChange: "transform" }}
                      className={`gsap-dot-fill gsap-dot-fill-${idx} block h-full w-full bg-[#80c040] rounded-full origin-left ${
                        isCurrent ? "opacity-100" : "opacity-0"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* =================================================================
            RIGHT COLUMN (5 cols): Clean, Airy Login Form & Flat Role Cards
            ================================================================= */}
        <section className="lg:col-span-5 flex flex-col justify-between px-6 py-8 sm:px-9 sm:py-10">
          {/* Header */}
          <div className="gsap-right-item">
            <div className="mb-4">
              <BrandLogo variant="default" showAddress={true} markSize={44} />
            </div>
            <h1 className="text-[26px] font-semibold text-[#004860] tracking-tight leading-tight">
              Đăng nhập
            </h1>
            <p className="text-[13.5px] text-[#5c7a86] mt-1.5 leading-relaxed">
              Chọn vai trò làm việc hoặc nhập thông tin tài khoản của bạn.
            </p>
          </div>

          {/* Form Body */}
          <form
            className="my-auto py-6 flex flex-col gap-5"
            onSubmit={handleLogin}
          >
            {errorMsg && (
              <div className="px-3.5 py-2.5 rounded-xl bg-red-50/90 border border-red-200 text-red-700 text-[13px] flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">
                  error
                </span>
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Flat / Minimal Icon Cards for Role Selection */}
            <div className="gsap-right-item">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[12px] font-medium text-[#5c7a86]">
                  Chọn vai trò đăng nhập
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {ROLES.map((role, idx) => {
                  const selected = username === role.u;
                  return (
                    <button
                      key={role.u}
                      type="button"
                      onClick={() => handleSelectRole(idx)}
                      className={`group flex flex-col items-center justify-center py-3 px-2 rounded-xl border transition-all duration-200 cursor-pointer ${
                        selected
                          ? "bg-[#e8f6f8] border-[#086880] text-[#004860] shadow-[0_2px_10px_rgba(8,104,128,0.12)]"
                          : "bg-[#f6fafa] border-[#dce8eb] text-[#2c4c58] hover:bg-white hover:border-[#89a5b0] hover:text-[#004860]"
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[20px] mb-1 transition-colors ${
                          selected
                            ? "text-[#086880]"
                            : "text-[#5c7a86] group-hover:text-[#004860]"
                        }`}
                      >
                        {role.icon}
                      </span>
                      <span className="text-[12.5px] font-semibold leading-tight">
                        {role.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Clean Account & Password Inputs */}
            <div className="gsap-field-group flex flex-col gap-4">
              <div className="gsap-right-item flex flex-col gap-1.5">
                <label
                  htmlFor="username"
                  className="text-[13px] font-medium text-[#2c4c58]"
                >
                  Tài khoản
                </label>
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined absolute left-3.5 text-[#89a5b0] text-[19px] pointer-events-none">
                    person
                  </span>
                  <input
                    id="username"
                    name="username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Nhập tên đăng nhập"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-white/95 border border-[#dce8eb] text-[14px] text-[#072a36] placeholder:text-[#89a5b0] focus:outline-none focus:border-[#086880] focus:ring-4 focus:ring-[#086880]/15 transition-all"
                  />
                </div>
              </div>

              <div className="gsap-right-item flex flex-col gap-1.5">
                <label
                  htmlFor="password"
                  className="text-[13px] font-medium text-[#2c4c58]"
                >
                  Mật khẩu
                </label>
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined absolute left-3.5 text-[#89a5b0] text-[19px] pointer-events-none">
                    lock
                  </span>
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    className="w-full h-11 pl-10 pr-10 rounded-xl bg-white/95 border border-[#dce8eb] text-[14px] text-[#072a36] placeholder:text-[#89a5b0] focus:outline-none focus:border-[#086880] focus:ring-4 focus:ring-[#086880]/15 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    title="Hiện / Ẩn mật khẩu"
                    className="absolute right-3.5 text-[#89a5b0] hover:text-[#2c4c58] flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-[19px]">
                      {showPassword ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <div className="gsap-right-item pt-1">
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-[#086880] hover:bg-[#004860] active:scale-[0.99] text-white text-[14px] font-semibold shadow-[0_8px_20px_-6px_rgba(8,104,128,0.45)] hover:shadow-[0_12px_24px_-6px_rgba(0,72,96,0.55)] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <span>{loading ? "Đang đăng nhập..." : "Đăng nhập"}</span>
                <span className="material-symbols-outlined text-[18px]">
                  arrow_forward
                </span>
              </button>
            </div>
          </form>

          {/* Minimalist Footer */}
          <div className="gsap-right-item pt-4 border-t border-slate-200/60 flex items-center justify-between text-[12px] text-[#94a3b8]">
            <span>Nhà thuốc Minh Đức</span>
            <span>TP. Hồ Chí Minh</span>
          </div>
        </section>
      </div>
    </main>
  );
}
