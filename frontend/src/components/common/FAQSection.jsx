"use client";

import React, { useState } from "react";

export const defaultFaqItems = [
  {
    id: 1,
    question: "What products does MAXSEL AGENCIES offer?",
    answer:
      "MAXSEL AGENCIES offers a wide range of professional equipment, including commercial kitchen, bakery, refrigeration, café and coffee, supermarket, ice cream and juice bar, bar refrigeration, and pizzeria and QSR equipment.",
  },
  {
    id: 2,
    question: "Which industries does MAXSEL AGENCIES serve?",
    answer:
      "We serve a diverse range of businesses, including hotels, restaurants, bakeries, patisseries, cafés, coffee shops, supermarkets, ice cream parlours, juice bars, pizzerias and quick-service restaurants.",
  },
  {
    id: 3,
    question: "Which brands are available at MAXSEL AGENCIES?",
    answer:
      "Our brand portfolio includes established professional equipment brands such as Western, Hoshizaki, Trufrost & Butler, UNOX, RATIONAL, Victoria Arduino, Elektra and La Cimbali.",
  },
  {
    id: 4,
    question: "How can I enquire about a product?",
    answer:
      "You can submit an enquiry through our website contact form or reach our team directly by phone or email. Share your equipment requirements, and our team will assist you with the relevant information.",
  },
  {
    id: 5,
    question: "Does MAXSEL AGENCIES help businesses select suitable equipment?",
    answer:
      "Yes. We help businesses explore equipment options based on their specific requirements, available space, capacity and operational needs.",
  },
  {
    id: 6,
    question: "Where are MAXSEL AGENCIES branches located?",
    answer:
      "MAXSEL AGENCIES has branches in three locations across Kerala: Kochi, Trivandrum and Kollam. You can visit or contact the respective branches to discuss your equipment requirements.",
  },
  {
    id: 7,
    question: "Can I enquire about multiple equipment categories or a complete setup?",
    answer:
      "Yes. You can enquire about individual products, multiple equipment categories or complete equipment requirements for your business. Share your requirements with our team, and we will help you explore suitable options.",
  },
];

export default function FAQSection({
  title = "Frequently Asked Questions",
  subtitle = "Find quick answers about our commercial equipment portfolio, supported industries, brands, and branch network across Kerala.",
  items = defaultFaqItems,
}) {
  const [openIndex, setOpenIndex] = useState(0);

  const toggleItem = (idx) => {
    setOpenIndex((prev) => (prev === idx ? -1 : idx));
  };

  return (
    <section
      id="faq"
      className="w-full py-16 sm:py-20 bg-[#F8FAFC] border-t border-slate-100 font-poppins"
    >
      <div className="container mx-auto px-4 xl:px-[80px] max-w-[1728px]">
        <div className="max-w-[960px] mx-auto flex flex-col gap-10 sm:gap-12">
          {/* Centered Header */}
          <div className="flex flex-col items-center text-center gap-3 max-w-3xl mx-auto">
            <span className="text-[#E11D48] font-semibold text-xs sm:text-sm tracking-wider uppercase">
              FAQ
            </span>
            <h2 className="text-[#0F172A] text-[28px] sm:text-[36px] md:text-[42px] font-semibold leading-tight">
              {title}
            </h2>
            <p className="text-[#475569] text-[15px] sm:text-[17px] leading-relaxed mt-1">
              {subtitle}
            </p>
          </div>

          {/* Centered Accordion List Underneath */}
          <div className="flex flex-col gap-3.5 w-full">
            {items.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div
                  key={item.id ?? idx}
                  className={`rounded-[14px] border transition-all duration-200 bg-white ${
                    isOpen
                      ? "border-[#E11D48]/35 shadow-sm"
                      : "border-[#E2E8F0] hover:border-slate-300"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleItem(idx)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-4 px-5 sm:px-6 py-4 sm:py-5 text-left cursor-pointer"
                  >
                    <span className="flex items-start gap-3 text-[#0F172A] font-semibold text-[15px] sm:text-[17px] leading-snug">
                      <span className="text-[#E11D48] font-semibold shrink-0">
                        {idx + 1}.
                      </span>
                      <span>{item.question}</span>
                    </span>
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        isOpen
                          ? "bg-[#E11D48] text-white"
                          : "bg-slate-100 text-[#475569]"
                      }`}
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={`transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </span>
                  </button>

                  {isOpen && (
                    <div className="px-5 sm:px-6 pb-5 pt-0 pl-[46px] sm:pl-[52px]">
                      <p className="text-[#475569] text-[14px] sm:text-[15px] leading-[165%]">
                        {item.answer}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
