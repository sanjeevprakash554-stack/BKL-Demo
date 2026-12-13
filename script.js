/**
 * BKL ASSOCIATION — Master Client-Side Script
 * Accessible Navigation, Interactive Financial Calculators Suite,
 * FAQ Accordion, and Multi-Step Eligibility Inquiry Wizard.
 */

(function () {
  "use strict";

  // Check prefers-reduced-motion
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ==========================================================================
     1. Navigation & Header
     ========================================================================== */
  var nav = document.getElementById("site-nav");
  var toggle = document.querySelector("[data-nav-toggle]");
  var backToTop = document.querySelector("[data-back-to-top]");

  function setNav(open) {
    if (!nav || !toggle) return;
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    if (!open) closeAllDropdowns();
  }

  function closeAllDropdowns() {
    document.querySelectorAll("[data-nav-dropdown]").forEach(function (dd) {
      dd.classList.remove("is-open");
      var btn = dd.querySelector("[data-dropdown-toggle]");
      if (btn) btn.setAttribute("aria-expanded", "false");
    });
  }

  document.querySelectorAll("[data-dropdown-toggle]").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var dd = btn.closest("[data-nav-dropdown]");
      if (!dd) return;
      var willOpen = !dd.classList.contains("is-open");
      closeAllDropdowns();
      if (willOpen) {
        dd.classList.add("is-open");
        btn.setAttribute("aria-expanded", "true");
      }
    });
  });

  if (toggle) {
    toggle.addEventListener("click", function () {
      setNav(!nav.classList.contains("is-open"));
    });
  }

  if (nav) {
    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        window.setTimeout(function () {
          setNav(false);
        }, 50);
      });
    });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      setNav(false);
      closeAllDropdowns();
    }
  });

  document.addEventListener("click", function (event) {
    if (!event.target.closest("[data-nav-dropdown]")) {
      closeAllDropdowns();
    }
    if (!nav || !toggle || !nav.classList.contains("is-open")) return;
    if (!nav.contains(event.target) && !toggle.contains(event.target)) {
      setNav(false);
    }
  });

  // Back to Top Button
  if (backToTop) {
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (!ticking) {
        window.requestAnimationFrame(function () {
          backToTop.classList.toggle("is-visible", window.scrollY > 350);
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });

    backToTop.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    });
  }

  // Scroll Reveal Animations
  if (!reduceMotion && "IntersectionObserver" in window) {
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    document.querySelectorAll(".reveal").forEach(function (el) {
      observer.observe(el);
    });
  } else {
    document.querySelectorAll(".reveal").forEach(function (el) {
      el.classList.add("is-visible");
    });
  }

  /* ==========================================================================
     2. FAQ Accordion Components
     ========================================================================== */
  document.querySelectorAll(".faq-item").forEach(function (item) {
    var button = item.querySelector("button");
    var panel = item.querySelector(".panel");
    if (!button || !panel) return;

    button.addEventListener("click", function () {
      var isExpanded = button.getAttribute("aria-expanded") === "true";

      // Optional: close other open panels in same accordion container
      var container = item.closest(".faq-container") || item.parentElement;
      if (container) {
        container.querySelectorAll(".faq-item button").forEach(function (otherBtn) {
          if (otherBtn !== button) {
            otherBtn.setAttribute("aria-expanded", "false");
            var otherPanel = otherBtn.parentElement.querySelector(".panel");
            if (otherPanel) otherPanel.hidden = true;
          }
        });
      }

      button.setAttribute("aria-expanded", isExpanded ? "false" : "true");
      panel.hidden = isExpanded;
    });
  });

  /* ==========================================================================
     3. Financial Utilities (Indian Currency Formatter & Math)
     ========================================================================== */
  function formatINR(number) {
    var val = Math.round(Number(number) || 0);
    try {
      return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
      }).format(val);
    } catch (e) {
      return "₹ " + val.toLocaleString("en-IN");
    }
  }

  function formatLakhsCr(number) {
    var n = Number(number) || 0;
    if (n >= 10000000) {
      var cr = (n / 10000000).toFixed(2).replace(/\.00$/, "");
      var unit = Number(cr) > 1 ? " Crores" : " Crore";
      return "₹ " + cr + unit;
    }
    if (n >= 100000) {
      var lk = (n / 100000).toFixed(2).replace(/\.00$/, "");
      return "₹ " + lk + " Lakhs";
    }
    return formatINR(n);
  }

  /**
   * Standard Reducing-Balance EMI Calculation
   * EMI = P × r × (1 + r)^n / ((1 + r)^n − 1)
   */
  function calculateEMI(principal, annualRate, tenureYears) {
    var P = Math.max(0, Number(principal) || 0);
    var rate = Math.max(0, Number(annualRate) || 0);
    var years = Math.max(1, Number(tenureYears) || 1);
    var n = years * 12;

    if (P <= 0) {
      return { emi: 0, totalPayment: 0, totalInterest: 0, principalRatio: 100, interestRatio: 0 };
    }

    if (rate <= 0) {
      var zeroEmi = Math.round(P / n);
      return {
        emi: zeroEmi,
        totalPayment: P,
        totalInterest: 0,
        principalRatio: 100,
        interestRatio: 0
      };
    }

    var r = rate / 12 / 100;
    var factor = Math.pow(1 + r, n);
    var emi = Math.round((P * r * factor) / (factor - 1));
    var totalPayment = emi * n;
    var totalInterest = Math.max(0, totalPayment - P);

    var principalRatio = Math.round((P / totalPayment) * 100);
    var interestRatio = 100 - principalRatio;

    return {
      emi: emi,
      totalPayment: totalPayment,
      totalInterest: totalInterest,
      principalRatio: principalRatio,
      interestRatio: interestRatio
    };
  }

  /* ==========================================================================
     4. Interactive Calculator Suite Controller
     ========================================================================== */
  var calcContainer = document.querySelector("[data-calc-suite]");
  if (calcContainer) {
    // --- Tabs Switching ---
    var tabs = calcContainer.querySelectorAll("[data-calc-tab]");
    var panels = calcContainer.querySelectorAll("[data-calc-panel]");

    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        var targetId = tab.getAttribute("data-calc-tab");
        tabs.forEach(function (t) {
          t.classList.remove("is-active");
          t.setAttribute("aria-selected", "false");
        });
        panels.forEach(function (p) {
          p.hidden = true;
        });

        tab.classList.add("is-active");
        tab.setAttribute("aria-selected", "true");
        var activePanel = calcContainer.querySelector('[data-calc-panel="' + targetId + '"]');
        if (activePanel) activePanel.hidden = false;
      });
    });

    // --- Tool 1: Home Loan EMI Calculator ---
    var amountRange = document.getElementById("calc-amount-range");
    var amountInput = document.getElementById("calc-amount-input");
    var rateRange = document.getElementById("calc-rate-range");
    var rateInput = document.getElementById("calc-rate-input");
    var tenureRange = document.getElementById("calc-tenure-range");
    var tenureInput = document.getElementById("calc-tenure-input");

    var emiDisplay = document.getElementById("calc-emi-val");
    var principalDisplay = document.getElementById("calc-principal-val");
    var interestDisplay = document.getElementById("calc-interest-val");
    var totalDisplay = document.getElementById("calc-total-val");
    var barPrincipal = document.getElementById("calc-bar-p");
    var barInterest = document.getElementById("calc-bar-i");
    var legendP = document.getElementById("calc-legend-p");
    var legendI = document.getElementById("calc-legend-i");
    var calcApplyBtn = document.getElementById("calc-apply-btn");

    function updateEMICalculator() {
      if (!amountRange || !amountInput || !rateRange || !rateInput || !tenureRange || !tenureInput) return;

      var P = Number(amountRange.value);
      var R = Number(rateRange.value);
      var T = Number(tenureRange.value);

      var res = calculateEMI(P, R, T);

      if (emiDisplay) emiDisplay.textContent = formatINR(res.emi);
      if (principalDisplay) principalDisplay.textContent = formatINR(P);
      if (interestDisplay) interestDisplay.textContent = formatINR(res.totalInterest);
      if (totalDisplay) totalDisplay.textContent = formatINR(res.totalPayment);

      if (barPrincipal && barInterest) {
        barPrincipal.style.width = res.principalRatio + "%";
        barInterest.style.width = res.interestRatio + "%";
      }

      if (legendP) legendP.textContent = "Principal: " + res.principalRatio + "% (" + formatLakhsCr(P) + ")";
      if (legendI) legendI.textContent = "Total Interest: " + res.interestRatio + "% (" + formatLakhsCr(res.totalInterest) + ")";

      // Update CTA with current amount
      if (calcApplyBtn) {
        calcApplyBtn.href = "apply.html?amount=" + P + "&tenure=" + T;
      }
    }

    function bindSync(rangeEl, inputEl, isCurrency) {
      if (!rangeEl || !inputEl) return;
      rangeEl.addEventListener("input", function () {
        inputEl.value = isCurrency ? Number(rangeEl.value).toLocaleString("en-IN") : rangeEl.value;
        updateEMICalculator();
      });
      inputEl.addEventListener("input", function () {
        var raw = Number(String(inputEl.value).replace(/,/g, "").trim()) || 0;
        if (raw >= Number(rangeEl.min) && raw <= Number(rangeEl.max)) {
          rangeEl.value = raw;
        }
        updateEMICalculator();
      });
      inputEl.addEventListener("blur", function () {
        var raw = Number(String(inputEl.value).replace(/,/g, "").trim()) || 0;
        var clamped = Math.max(Number(rangeEl.min), Math.min(Number(rangeEl.max), raw));
        rangeEl.value = clamped;
        inputEl.value = isCurrency ? clamped.toLocaleString("en-IN") : clamped;
        updateEMICalculator();
      });
    }

    bindSync(amountRange, amountInput, true);
    bindSync(rateRange, rateInput, false);
    bindSync(tenureRange, tenureInput, false);
    updateEMICalculator();

    // --- Tool 2: Affordability Estimator ---
    var incomeInput = document.getElementById("afford-income");
    var existingEmiInput = document.getElementById("afford-existing");
    var proposedEmiInput = document.getElementById("afford-proposed");
    var syncEmiBtn = document.getElementById("afford-sync-btn");

    var affordTotalDisplay = document.getElementById("afford-total-emi");
    var affordRemainingDisplay = document.getElementById("afford-remaining");
    var affordDtiBadge = document.getElementById("afford-dti-badge");
    var affordDtiBar = document.getElementById("afford-dti-fill");
    var affordAdvice = document.getElementById("afford-advice");

    function updateAffordability() {
      if (!incomeInput || !existingEmiInput || !proposedEmiInput) return;

      var income = Number(String(incomeInput.value).replace(/,/g, "").trim()) || 0;
      var existing = Number(String(existingEmiInput.value).replace(/,/g, "").trim()) || 0;
      var proposed = Number(String(proposedEmiInput.value).replace(/,/g, "").trim()) || 0;

      var totalEmi = existing + proposed;
      var remaining = income - totalEmi;
      var dti = income > 0 ? Math.round((totalEmi / income) * 100) : 0;

      if (affordTotalDisplay) affordTotalDisplay.textContent = formatINR(totalEmi);
      if (affordRemainingDisplay) affordRemainingDisplay.textContent = formatINR(remaining);

      if (affordDtiBadge && affordDtiBar && affordAdvice) {
        affordDtiBar.style.width = Math.min(100, dti) + "%";

        if (income <= 0) {
          affordDtiBadge.className = "dti-badge";
          affordDtiBadge.textContent = "Enter monthly income";
          affordDtiBar.style.background = "#CBD5E1";
          affordAdvice.textContent = "Please provide your monthly take-home income to calculate debt-to-income ratio.";
        } else if (dti <= 40) {
          affordDtiBadge.className = "dti-badge safe";
          affordDtiBadge.textContent = "EMI Ratio: " + dti + "% (Comfortable)";
          affordDtiBar.style.background = "var(--success)";
          affordAdvice.textContent = "Your total EMI obligation is within the 40% benchmark generally preferred by major lenders.";
        } else if (dti <= 50) {
          affordDtiBadge.className = "dti-badge moderate";
          affordDtiBadge.textContent = "EMI Ratio: " + dti + "% (Moderate)";
          affordDtiBar.style.background = "var(--warning)";
          affordAdvice.textContent = "Your EMI takes up 40%–50% of your net income. Consider extending the tenure to reduce your monthly installment.";
        } else {
          affordDtiBadge.className = "dti-badge high";
          affordDtiBadge.textContent = "EMI Ratio: " + dti + "% (High Debt Burden)";
          affordDtiBar.style.background = "var(--danger)";
          affordAdvice.textContent = "Your total monthly EMIs exceed 50% of income. Lenders may require a co-applicant or lower loan amount to meet eligibility guidelines.";
        }
      }
    }

    [incomeInput, existingEmiInput, proposedEmiInput].forEach(function (inp) {
      if (inp) {
        inp.addEventListener("input", updateAffordability);
      }
    });

    if (syncEmiBtn) {
      syncEmiBtn.addEventListener("click", function () {
        if (amountRange && rateRange && tenureRange && proposedEmiInput) {
          var P = Number(amountRange.value);
          var R = Number(rateRange.value);
          var T = Number(tenureRange.value);
          var res = calculateEMI(P, R, T);
          proposedEmiInput.value = res.emi;
          updateAffordability();
        }
      });
    }

    updateAffordability();

    // --- Tool 3: Scenario Comparison Tool ---
    var scAmtA = document.getElementById("sc-amt-a");
    var scRateA = document.getElementById("sc-rate-a");
    var scTenureA = document.getElementById("sc-tenure-a");

    var scAmtB = document.getElementById("sc-amt-b");
    var scRateB = document.getElementById("sc-rate-b");
    var scTenureB = document.getElementById("sc-tenure-b");

    var scEmiA = document.getElementById("sc-emi-a");
    var scTotalA = document.getElementById("sc-total-a");
    var scInterestA = document.getElementById("sc-interest-a");

    var scEmiB = document.getElementById("sc-emi-b");
    var scTotalB = document.getElementById("sc-total-b");
    var scInterestB = document.getElementById("sc-interest-b");

    var scDiffSummary = document.getElementById("sc-diff-text");

    function updateScenarioComparison() {
      if (!scAmtA || !scRateA || !scTenureA || !scAmtB || !scRateB || !scTenureB) return;

      var pA = Number(scAmtA.value) || 0;
      var rA = Number(scRateA.value) || 0;
      var tA = Number(scTenureA.value) || 1;

      var pB = Number(scAmtB.value) || 0;
      var rB = Number(scRateB.value) || 0;
      var tB = Number(scTenureB.value) || 1;

      var resA = calculateEMI(pA, rA, tA);
      var resB = calculateEMI(pB, rB, tB);

      if (scEmiA) scEmiA.textContent = formatINR(resA.emi);
      if (scTotalA) scTotalA.textContent = formatINR(resA.totalPayment);
      if (scInterestA) scInterestA.textContent = formatINR(resA.totalInterest);

      if (scEmiB) scEmiB.textContent = formatINR(resB.emi);
      if (scTotalB) scTotalB.textContent = formatINR(resB.totalPayment);
      if (scInterestB) scInterestB.textContent = formatINR(resB.totalInterest);

      if (scDiffSummary) {
        var emiDiff = resA.emi - resB.emi;
        var interestDiff = resA.totalInterest - resB.totalInterest;

        var emiMsg = "";
        if (emiDiff > 0) {
          emiMsg = "Scenario A requires <strong>" + formatINR(Math.abs(emiDiff)) + " more per month</strong> than Scenario B.";
        } else if (emiDiff < 0) {
          emiMsg = "Scenario A requires <strong>" + formatINR(Math.abs(emiDiff)) + " less per month</strong> than Scenario B.";
        } else {
          emiMsg = "Both scenarios have the exact same monthly EMI.";
        }

        var intMsg = "";
        if (interestDiff > 0) {
          intMsg = "Over the full tenure, Scenario B saves <strong>" + formatINR(Math.abs(interestDiff)) + " in total interest</strong>.";
        } else if (interestDiff < 0) {
          intMsg = "Over the full tenure, Scenario A saves <strong>" + formatINR(Math.abs(interestDiff)) + " in total interest</strong>.";
        } else {
          intMsg = "Total interest paid across both scenarios is identical.";
        }

        scDiffSummary.innerHTML = emiMsg + " " + intMsg;
      }
    }

    [scAmtA, scRateA, scTenureA, scAmtB, scRateB, scTenureB].forEach(function (inp) {
      if (inp) {
        inp.addEventListener("input", updateScenarioComparison);
      }
    });

    // Preset buttons
    document.querySelectorAll("[data-scenario-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var preset = btn.getAttribute("data-scenario-preset");
        if (preset === "tenure-15-20") {
          scAmtA.value = 3000000;
          scRateA.value = 8.5;
          scTenureA.value = 15;
          scAmtB.value = 3000000;
          scRateB.value = 8.5;
          scTenureB.value = 20;
        } else if (preset === "rate-diff") {
          scAmtA.value = 3500000;
          scRateA.value = 8.5;
          scTenureA.value = 20;
          scAmtB.value = 3500000;
          scRateB.value = 9.25;
          scTenureB.value = 20;
        } else if (preset === "amount-diff") {
          scAmtA.value = 2500000;
          scRateA.value = 8.75;
          scTenureA.value = 20;
          scAmtB.value = 4000000;
          scRateB.value = 8.75;
          scTenureB.value = 20;
        }
        updateScenarioComparison();
      });
    });

    updateScenarioComparison();

    // Activate specific calculator tab if requested via URL hash or ?tool=
    try {
      var hashTab = (window.location.hash || "").replace("#calc-panel-", "");
      var qTool = new URLSearchParams(window.location.search).get("tool");
      var targetTabName = qTool || (["emi", "afford", "compare", "personal", "bt"].indexOf(hashTab) !== -1 ? hashTab : "");
      if (targetTabName) {
        var matchingTab = calcContainer.querySelector('[data-calc-tab="' + targetTabName + '"]');
        if (matchingTab) matchingTab.click();
      }
    } catch (e) {}
  }

  /* --------------------------------------------------------------------------
     4B. Personal Loan EMI Calculator (₹5 Lakhs – ₹25 Lakhs)
     -------------------------------------------------------------------------- */
  document.querySelectorAll("[data-pl-calculator]").forEach(function (box) {
    var amtInput = box.querySelector('[data-pl-field="amountInput"]');
    var amtRange = box.querySelector('[data-pl-field="amountRange"]');
    var rateInput = box.querySelector('[data-pl-field="rateInput"]');
    var rateRange = box.querySelector('[data-pl-field="rateRange"]');
    var tenInput = box.querySelector('[data-pl-field="tenureInput"]');
    var tenRange = box.querySelector('[data-pl-field="tenureRange"]');

    var outEmi = box.querySelector('[data-pl-out="emi"]');
    var outPrincipal = box.querySelector('[data-pl-out="principal"]');
    var outInterest = box.querySelector('[data-pl-out="interest"]');
    var outTotal = box.querySelector('[data-pl-out="total"]');
    var outLink = box.querySelector('[data-pl-out="applyLink"]');

    function updatePlCalc() {
      var P = Math.min(2500000, Math.max(500000, Number((amtRange && amtRange.value) || 1000000)));
      var R = Math.min(28, Math.max(9, Number((rateRange && rateRange.value) || 12)));
      var T = Math.min(7, Math.max(1, Number((tenRange && tenRange.value) || 4)));

      var res = calculateEMI(P, R, T);
      if (outEmi) outEmi.textContent = formatINR(res.emi);
      if (outPrincipal) outPrincipal.textContent = formatINR(P);
      if (outInterest) outInterest.textContent = formatINR(res.totalInterest);
      if (outTotal) outTotal.textContent = formatINR(res.totalPayment);
      if (outLink && outLink.getAttribute("href") && outLink.getAttribute("href").indexOf("apply.html") !== -1) {
        outLink.setAttribute("href", "apply.html?product=Personal%20Loan&amount=" + P);
      }
    }

    if (amtRange && amtInput) {
      amtRange.addEventListener("input", function () {
        amtInput.value = Number(amtRange.value).toLocaleString("en-IN");
        updatePlCalc();
      });
      amtInput.addEventListener("input", function () {
        var val = Number(String(amtInput.value).replace(/,/g, "").trim());
        if (Number.isFinite(val) && val > 0) {
          amtRange.value = Math.min(2500000, Math.max(500000, val));
          updatePlCalc();
        }
      });
      amtInput.addEventListener("blur", function () {
        var val = Number(String(amtInput.value).replace(/,/g, "").trim());
        var clamped = Math.min(2500000, Math.max(500000, Number.isFinite(val) ? val : 1000000));
        amtRange.value = clamped;
        amtInput.value = clamped.toLocaleString("en-IN");
        updatePlCalc();
      });
    }

    if (rateRange && rateInput) {
      rateRange.addEventListener("input", function () { rateInput.value = rateRange.value; updatePlCalc(); });
      rateInput.addEventListener("input", function () {
        var val = Number(rateInput.value);
        if (Number.isFinite(val)) {
          rateRange.value = Math.min(28, Math.max(9, val));
          updatePlCalc();
        }
      });
    }

    if (tenRange && tenInput) {
      tenRange.addEventListener("input", function () { tenInput.value = tenRange.value; updatePlCalc(); });
      tenInput.addEventListener("input", function () {
        var val = Number(tenInput.value);
        if (Number.isFinite(val)) {
          tenRange.value = Math.min(7, Math.max(1, val));
          updatePlCalc();
        }
      });
    }

    updatePlCalc();
  });

  /* --------------------------------------------------------------------------
     4C. Universal Balance Transfer Comparison & Break-Even Calculator
     -------------------------------------------------------------------------- */
  function calculateBalanceTransfer(params) {
    var P = Math.max(0, Number(params.outstanding) || 0);
    var oldRate = Math.max(0.1, Number(params.existingRate) || 9.5);
    var oldYears = Math.max(1, Number(params.remTenure) || 15);
    var newRate = Math.max(0.1, Number(params.newRate) || 8.5);
    var newYears = Math.max(1, Number(params.newTenure) || oldYears);
    var cost = Math.max(0, Number(params.transferCost) || 0);

    var oldCalc = calculateEMI(P, oldRate, oldYears);
    var userOldEmi = Number(params.existingEmi);
    var oldEmi = (Number.isFinite(userOldEmi) && userOldEmi > 0) ? Math.round(userOldEmi) : oldCalc.emi;
    var oldTotalInt = Math.max(0, (oldEmi * oldYears * 12) - P);

    var newCalc = calculateEMI(P, newRate, newYears);
    var newEmi = newCalc.emi;
    var newTotalInt = newCalc.totalInterest;

    var monthlyDiff = oldEmi - newEmi;
    var netInterestDiff = (oldTotalInt - newTotalInt) - cost;

    var breakEvenText = "No monthly EMI reduction under current inputs";
    if (cost <= 0 && monthlyDiff > 0) {
      breakEvenText = "Immediate (Rs. 0 transfer cost entered)";
    } else if (monthlyDiff > 0) {
      var months = Math.ceil(cost / monthlyDiff);
      breakEvenText = "~" + months + (months === 1 ? " month" : " months") + " (based on EMI difference)";
    } else if (netInterestDiff > 0) {
      breakEvenText = "Interest difference only (EMI unchanged/higher)";
    }

    return {
      oldEmi: oldEmi,
      newEmi: newEmi,
      emiDiff: monthlyDiff,
      oldInt: oldTotalInt,
      newInt: newTotalInt,
      netDiff: netInterestDiff,
      breakeven: breakEvenText
    };
  }

  document.querySelectorAll("[data-bt-calculator]").forEach(function (box) {
    function getField(attrName, idName) {
      return box.querySelector('[data-bt-field="' + attrName + '"]') || (idName ? box.querySelector("#" + idName) : null);
    }
    function getOut(attrName, idName) {
      return box.querySelector('[data-bt-out="' + attrName + '"]') || (idName ? box.querySelector("#" + idName) : null);
    }

    var fields = {
      outstanding: getField("outstanding", "bt-outstanding"),
      existingRate: getField("existingRate", "bt-existing-rate"),
      existingEmi: getField("existingEmi", "bt-existing-emi"),
      remTenure: getField("remTenure", "bt-rem-tenure"),
      newRate: getField("newRate", "bt-new-rate"),
      newTenure: getField("newTenure", "bt-new-tenure"),
      transferCost: getField("transferCost", "bt-transfer-cost")
    };

    var outs = {
      emiDiff: getOut("emiDiff", "bt-emi-diff"),
      oldEmi: getOut("oldEmi", "bt-res-old-emi"),
      newEmi: getOut("newEmi", "bt-res-new-emi"),
      oldInt: getOut("oldInt", "bt-res-old-int"),
      newInt: getOut("newInt", "bt-res-new-int"),
      netDiff: getOut("netDiff", "bt-res-net-diff"),
      breakeven: getOut("breakeven", "bt-res-breakeven")
    };

    function parseVal(el) {
      if (!el) return NaN;
      return Number(String(el.value || "").replace(/,/g, "").replace(/[₹\s]/g, "").trim());
    }

    function updateBt() {
      var res = calculateBalanceTransfer({
        outstanding: parseVal(fields.outstanding),
        existingRate: parseVal(fields.existingRate),
        existingEmi: parseVal(fields.existingEmi),
        remTenure: parseVal(fields.remTenure),
        newRate: parseVal(fields.newRate),
        newTenure: parseVal(fields.newTenure),
        transferCost: parseVal(fields.transferCost)
      });

      if (outs.emiDiff) {
        if (res.emiDiff > 0) outs.emiDiff.textContent = formatINR(res.emiDiff) + " / mo lower";
        else if (res.emiDiff < 0) outs.emiDiff.textContent = formatINR(Math.abs(res.emiDiff)) + " / mo higher";
        else outs.emiDiff.textContent = formatINR(0);
      }
      if (outs.oldEmi) outs.oldEmi.textContent = formatINR(res.oldEmi);
      if (outs.newEmi) outs.newEmi.textContent = formatINR(res.newEmi);
      if (outs.oldInt) outs.oldInt.textContent = formatINR(res.oldInt);
      if (outs.newInt) outs.newInt.textContent = formatINR(res.newInt);
      if (outs.netDiff) {
        outs.netDiff.textContent = (res.netDiff < 0 ? "-" : "") + formatINR(Math.abs(res.netDiff));
      }
      if (outs.breakeven) outs.breakeven.textContent = res.breakeven;
    }

    Object.keys(fields).forEach(function (k) {
      if (fields[k]) fields[k].addEventListener("input", updateBt);
    });
    updateBt();
  });

  /* ==========================================================================
     5. Shared Validation, API Helper & 7-Product Enquiry Engine
     ========================================================================== */
  function getBklApiBase() {
    if (window.BKL_API_BASE !== undefined && window.BKL_API_BASE !== null) {
      return String(window.BKL_API_BASE).replace(/\/$/, "");
    }
    var hostname = window.location.hostname || "";
    var port = window.location.port || "";
    if (window.location.protocol === "file:" || ((hostname === "localhost" || hostname === "127.0.0.1") && port !== "5000")) {
      return "http://localhost:5000";
    }
    return "";
  }

  function cleanPhone(val) {
    var s = String(val || "").trim().replace(/[\s\-\(\)]/g, "");
    if (s.indexOf("+91") === 0) s = s.substring(3);
    if (s.indexOf("91") === 0 && s.length === 12) s = s.substring(2);
    if (s.indexOf("0") === 0 && s.length === 11) s = s.substring(1);
    return s;
  }

  function isValidEmail(val) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(val || "").trim());
  }

  function parseNumericInput(val) {
    var cleaned = String(val || "").replace(/,/g, "").replace(/[₹\s]/g, "").trim();
    if (!cleaned) return NaN;
    return Number(cleaned);
  }

  function showRowError(row, message) {
    if (!row) return;
    row.classList.add("has-error");
    var err = row.querySelector(".field-error");
    if (err) err.textContent = message;
  }

  function clearRowError(row) {
    if (!row) return;
    row.classList.remove("has-error");
    var err = row.querySelector(".field-error");
    if (err) err.textContent = "";
  }

  var PRODUCT_RULES = {
    "Home Loan": {
      min: 500000,
      max: 50000000,
      amountLabel: "Desired Loan Amount (₹) *",
      hint: "Confirmed range for Home Loan: ₹5,00,000 to ₹5,00,00,000 (₹5L – ₹5Cr)."
    },
    "Loan Against Property": {
      min: 500000,
      max: 12500000,
      amountLabel: "Desired Loan Amount (₹) *",
      hint: "Confirmed range for LAP: ₹5,00,000 to ₹1,25,00,000 (₹5L – ₹1.25Cr)."
    },
    "Personal Loan": {
      min: 500000,
      max: 2500000,
      amountLabel: "Required Loan Amount (₹) *",
      hint: "Confirmed range for Personal Loan: ₹5,00,000 to ₹25,00,000 (₹5L – ₹25L)."
    },
    "Home Loan Balance Transfer": {
      min: 100000,
      max: null,
      amountLabel: "Current Outstanding Loan Amount (₹) *",
      hint: "No fixed product limit published. Enter your current outstanding loan balance."
    },
    "LAP Balance Transfer": {
      min: 100000,
      max: null,
      amountLabel: "Current Outstanding LAP Amount (₹) *",
      hint: "Subject to property valuation and lender eligibility."
    },
    "Commercial Property Purchase": {
      min: 100000,
      max: null,
      unrestrictedCommercial: true,
      amountLabel: "Required Loan Amount (₹) *",
      hint: "Loan amount is subject to property valuation and lender eligibility."
    },
    "Commercial Mortgage": {
      min: 100000,
      max: null,
      unrestrictedCommercial: true,
      amountLabel: "Required Loan Amount (₹) *",
      hint: "Loan amount is subject to property valuation, lender policy and applicant eligibility."
    }
  };

  function buildWhatsAppFollowUpUrl(refId, product, name, amountVal) {
    var msg = "Hello BKL Association, I submitted a " + product + " enquiry (Reference ID: " + refId + ")";
    if (name) msg += " for " + name;
    if (amountVal) msg += " (Amount: Rs. " + amountVal + ")";
    msg += ". Please guide me on the next steps.";
    return "https://wa.me/918072294235?text=" + encodeURIComponent(msg);
  }

  function submitEnquiryPayload(payload, fallbackFailMsg) {
    return fetch(getBklApiBase() + "/api/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        return res.json()
          .catch(function () { return {}; })
          .then(function (data) {
            return { ok: res.ok, status: res.status, data: data || {} };
          });
      })
      .then(function (result) {
        var data = result.data;
        var isDuplicate = result.status === 409 && data.duplicate === true;
        if ((result.ok || isDuplicate) && data.reference_id) {
          return {
            refId: data.reference_id,
            isDuplicate: isDuplicate,
            message: data.error || ""
          };
        }
        var apiErr = new Error(data.error || fallbackFailMsg || "Unable to submit enquiry right now.");
        apiErr.isServerResponse = true;
        apiErr.isDuplicate = isDuplicate;
        throw apiErr;
      });
  }

  function renderEnquiryConfirmation(containerEl, outcome, productName, payload) {
    var refId = outcome.refId;
    var errBanner = containerEl.querySelector("[data-form-error]");
    if (errBanner) {
      errBanner.style.display = "none";
      errBanner.textContent = "";
    }

    var refBadge = containerEl.querySelector("[data-ref-display]");
    if (refBadge) refBadge.textContent = "Reference ID: " + refId;

    var waBtn = containerEl.querySelector("[data-wa-followup]");
    if (waBtn) {
      waBtn.href = buildWhatsAppFollowUpUrl(refId, productName, payload.applicant_name, payload.loan_amount);
    }

    var successBox = containerEl.querySelector(".form-success");
    if (successBox) {
      var headingEl = successBox.querySelector("h3");
      var summaryEl = successBox.querySelector("p");
      if (headingEl) {
        if (!headingEl.dataset.origText) headingEl.dataset.origText = headingEl.textContent;
        headingEl.textContent = outcome.isDuplicate
          ? "Enquiry Already Submitted Recently"
          : headingEl.dataset.origText;
      }
      if (summaryEl) {
        if (!summaryEl.dataset.origText) summaryEl.dataset.origText = summaryEl.textContent;
        summaryEl.textContent = outcome.isDuplicate
          ? (outcome.message || ("The same " + productName + " enquiry was already submitted recently. Keep your existing Reference ID (" + refId + ") below for follow-up:"))
          : summaryEl.dataset.origText;
      }
      successBox.classList.add("is-visible");
      successBox.focus();
    }
  }

  function renderEnquiryError(errBanner, err, unavailableNotice) {
    if (!errBanner) return;
    if (err && (err.isDuplicate || err.isServerResponse)) {
      errBanner.textContent = err.message || "Unable to submit enquiry right now.";
    } else {
      errBanner.textContent = (err && err.message ? err.message + " " : "") + unavailableNotice;
    }
    errBanner.style.display = "block";
  }

  /* --------------------------------------------------------------------------
     5A. 7-Product Multi-Step Wizard Controller (apply.html)
     -------------------------------------------------------------------------- */
  var eligibilityForm = document.querySelector("[data-eligibility-form]");
  if (eligibilityForm) {
    var currentStep = 1;
    var isSubmitted = false;

    function getSelectedProduct() {
      var checked = eligibilityForm.querySelector('[name="loanType"]:checked');
      return checked ? checked.value : "Home Loan";
    }

    function getSelectedEmployment() {
      var checked = eligibilityForm.querySelector('[name="employment"]:checked');
      return checked ? checked.value : "Salaried";
    }

    function setGroupVisibility(groupName, show) {
      eligibilityForm.querySelectorAll('[data-wizard-group="' + groupName + '"]').forEach(function (el) {
        el.hidden = !show;
        el.style.display = show ? "" : "none";
      });
    }

    function updateWizardDynamicFields() {
      var prod = getSelectedProduct();
      var emp = getSelectedEmployment();
      var rules = PRODUCT_RULES[prod] || PRODUCT_RULES["Home Loan"];

      var amtLabel = document.getElementById("wizard-amount-label");
      var amtHint = document.getElementById("wizard-amount-hint");
      if (amtLabel) amtLabel.textContent = rules.amountLabel;
      if (amtHint) amtHint.textContent = rules.hint;

      var isHLOrLAP = prod === "Home Loan" || prod === "Loan Against Property";
      var isPersonal = prod === "Personal Loan";
      var isBT = prod === "Home Loan Balance Transfer" || prod === "LAP Balance Transfer";
      var isLapBT = prod === "LAP Balance Transfer";
      var isCommPurchase = prod === "Commercial Property Purchase";
      var isCommMortgage = prod === "Commercial Mortgage";
      var isComm = isCommPurchase || isCommMortgage;

      setGroupVisibility("hl_lap", isHLOrLAP);
      setGroupVisibility("org_details", isPersonal || isComm);
      setGroupVisibility("personal_only", isPersonal);
      setGroupVisibility("bt_only", isBT);
      setGroupVisibility("property_details", isBT || isComm || prod === "Loan Against Property");
      setGroupVisibility("property_type_row", isLapBT || isComm || prod === "Loan Against Property");
      setGroupVisibility("property_value_row", isLapBT || isComm);
      setGroupVisibility("cm_only", isCommMortgage);

      // Required states dynamically reflect visible sections
      var reqMap = {
        propertyStatus: isHLOrLAP,
        organization_name: isPersonal || isComm,
        work_experience: isPersonal,
        existing_lender: isBT,
        property_type: isLapBT || isComm,
        property_location: isBT || isComm,
        property_value: isLapBT || isComm,
        cm_ownership: isCommMortgage,
        loan_purpose: isCommMortgage
      };
      Object.keys(reqMap).forEach(function (name) {
        var fld = eligibilityForm.elements[name];
        if (!fld) return;
        if (reqMap[name]) fld.setAttribute("required", "required");
        else {
          fld.removeAttribute("required");
          clearRowError(fld.closest(".form-row"));
        }
      });

      var orgLabel = eligibilityForm.querySelector("[data-wizard-org-label]");
      var expLabel = eligibilityForm.querySelector("[data-wizard-exp-label]");
      if (orgLabel) {
        if (isComm) orgLabel.textContent = "Business / Firm Name *";
        else if (emp === "Salaried") orgLabel.textContent = "Company / Employer Name *";
        else if (emp === "Self-Employed Professional") orgLabel.textContent = "Practice / Firm Name *";
        else orgLabel.textContent = "Business Name *";
      }
      if (expLabel) {
        expLabel.textContent = emp === "Salaried" ? "Total Work Experience (Years) *" : "Business / Practice Vintage (Years) *";
      }
    }

    // URL parameter preselection (?product=... & ?amount=...)
    try {
      var urlParams = new URLSearchParams(window.location.search);
      var preProduct = urlParams.get("product");
      if (preProduct) {
        var normalizedPre = preProduct.trim().toLowerCase();
        var radios = eligibilityForm.querySelectorAll('[name="loanType"]');
        radios.forEach(function (r) {
          if (r.value.toLowerCase() === normalizedPre || r.value.toLowerCase().replace(/\s+/g, "-") === normalizedPre) {
            r.checked = true;
          }
        });
      }
      var preAmount = urlParams.get("amount");
      if (preAmount) {
        var amtInput = eligibilityForm.querySelector('[name="amount"]');
        if (amtInput && Number.isFinite(Number(preAmount))) {
          amtInput.value = Number(preAmount).toLocaleString("en-IN");
        }
      }
    } catch (e) {}

    eligibilityForm.addEventListener("change", function (event) {
      if (event.target && (event.target.name === "loanType" || event.target.name === "employment")) {
        updateWizardDynamicFields();
      }
    });
    updateWizardDynamicFields();

    function validateStep(step) {
      var valid = true;
      var stepPanel = eligibilityForm.querySelector('[data-step="' + step + '"]');
      if (!stepPanel) return true;

      var rows = stepPanel.querySelectorAll(".form-row");
      var prod = getSelectedProduct();
      var rules = PRODUCT_RULES[prod] || PRODUCT_RULES["Home Loan"];

      rows.forEach(function (row) {
        clearRowError(row);
        if (row.closest("[hidden]") || row.style.display === "none") return;

        var field = row.querySelector("input, select, textarea");
        if (!field) return;

        if (field.type === "radio") {
          var group = eligibilityForm.querySelectorAll('[name="' + field.name + '"]');
          var anyChecked = Array.prototype.some.call(group, function (item) { return item.checked; });
          if (field.hasAttribute("required") && !anyChecked) {
            valid = false;
            showRowError(row, "Please select an option.");
          }
          return;
        }

        if (field.type === "checkbox") {
          if (field.hasAttribute("required") && !field.checked) {
            valid = false;
            showRowError(row, "You must provide consent before submitting your inquiry.");
          }
          return;
        }

        var val = String(field.value || "").trim();
        if (field.hasAttribute("required") && val.length === 0) {
          valid = false;
          showRowError(row, "This field is required.");
          return;
        }

        if (field.name === "phone" && val.length > 0) {
          if (!/^[6-9]\d{9}$/.test(cleanPhone(val))) {
            valid = false;
            showRowError(row, "Please enter a valid 10-digit Indian mobile number (starting with 6-9).");
          }
        }

        if (field.name === "email" && val.length > 0 && !isValidEmail(val)) {
          valid = false;
          showRowError(row, "Please enter a valid email address.");
        }

        if (field.name === "amount" && val.length > 0) {
          var num = parseNumericInput(val);
          if (!Number.isFinite(num) || num <= 0) {
            valid = false;
            showRowError(row, "Please enter a valid numeric loan amount.");
          } else if (rules.min && num < rules.min) {
            valid = false;
            showRowError(row, "Minimum amount for " + prod + " is " + formatINR(rules.min) + ".");
          } else if (rules.max && num > rules.max) {
            valid = false;
            showRowError(row, "Maximum confirmed limit for " + prod + " is " + formatINR(rules.max) + ".");
          }
        }

        if ((field.name === "income" || field.name === "property_value" || field.name === "existing_bt_emi") && val.length > 0) {
          var nVal = parseNumericInput(val);
          if (!Number.isFinite(nVal) || nVal <= 0) {
            valid = false;
            showRowError(row, "Please enter a valid positive numeric amount.");
          }
        }
      });

      return valid;
    }

    function updateSummary() {
      var summaryList = eligibilityForm.querySelector("[data-summary]");
      if (!summaryList) return;

      var entries = [
        { key: "loanType", label: "Selected Financial Product", type: "radio" },
        { key: "amount", label: "Loan / Outstanding Amount", format: "inr" },
        { key: "employment", label: "Employment Type", type: "radio" },
        { key: "propertyStatus", label: "Property Status" },
        { key: "name", label: "Applicant Name" },
        { key: "phone", label: "Mobile Number", format: "phone" },
        { key: "email", label: "Email Address" },
        { key: "city", label: "City / District" },
        { key: "income", label: "Monthly Income", format: "inr" },
        { key: "emi", label: "Existing Monthly EMIs", format: "inr" },
        { key: "organization_name", label: "Company / Business Name" },
        { key: "work_experience", label: "Experience (Years)" },
        { key: "existing_lender", label: "Existing Lender" },
        { key: "current_rate", label: "Current Interest Rate (%)" },
        { key: "remaining_tenure", label: "Remaining Tenure (Years)" },
        { key: "property_type", label: "Property Type" },
        { key: "property_location", label: "Property Location" },
        { key: "property_value", label: "Estimated Property Value", format: "inr" },
        { key: "cm_ownership", label: "Ownership Status" },
        { key: "loan_purpose", label: "Purpose of Loan" }
      ];

      summaryList.innerHTML = "";
      entries.forEach(function (item) {
        var raw = "";
        if (item.type === "radio") {
          var r = eligibilityForm.querySelector('[name="' + item.key + '"]:checked');
          raw = r ? r.value : "";
        } else {
          var el = eligibilityForm.elements[item.key];
          if (!el || el.closest("[hidden]") || (el.closest(".form-row") && el.closest(".form-row").style.display === "none")) return;
          raw = String(el.value || "").trim();
        }
        if (!raw) return;

        var displayVal = raw;
        if (item.format === "inr") {
          var n = parseNumericInput(raw);
          if (Number.isFinite(n)) displayVal = formatINR(n);
        } else if (item.format === "phone") {
          displayVal = cleanPhone(raw);
        }

        var li = document.createElement("li");
        var sp = document.createElement("span");
        sp.textContent = item.label;
        var st = document.createElement("strong");
        st.textContent = displayVal;
        li.appendChild(sp);
        li.appendChild(st);
        summaryList.appendChild(li);
      });
    }

    function setStep(step) {
      currentStep = step;
      eligibilityForm.querySelectorAll("[data-step]").forEach(function (panel) {
        panel.hidden = Number(panel.getAttribute("data-step")) !== currentStep;
      });
      eligibilityForm.querySelectorAll(".progress li").forEach(function (item, idx) {
        var s = idx + 1;
        item.classList.toggle("is-active", s === currentStep);
        item.classList.toggle("is-complete", s < currentStep);
      });
      if (currentStep === 3) updateSummary();
      var formTop = eligibilityForm.getBoundingClientRect().top + window.pageYOffset - 100;
      window.scrollTo({ top: formTop, behavior: reduceMotion ? "auto" : "smooth" });
      var heading = eligibilityForm.querySelector('[data-step="' + currentStep + '"] h2');
      if (heading) heading.focus();
    }

    eligibilityForm.addEventListener("click", function (event) {
      var nextBtn = event.target.closest("[data-next]");
      var prevBtn = event.target.closest("[data-prev]");
      if (nextBtn && validateStep(currentStep)) setStep(Math.min(3, currentStep + 1));
      if (prevBtn) setStep(Math.max(1, currentStep - 1));
    });

    eligibilityForm.addEventListener("submit", function (event) {
      event.preventDefault();
      if (isSubmitted) return;
      if (!validateStep(3)) return;

      var errBanner = eligibilityForm.querySelector("[data-form-error]");
      if (errBanner) {
        errBanner.style.display = "none";
        errBanner.textContent = "";
      }

      var submitBtn = eligibilityForm.querySelector('[type="submit"]');
      var originalBtnText = submitBtn ? submitBtn.textContent : "Submit Loan Inquiry";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Submitting...";
      }

      var valOf = function (n) {
        var el = eligibilityForm.elements[n];
        return el ? String(el.value || "").trim() : "";
      };

      var prod = getSelectedProduct();
      var cleanAmt = parseNumericInput(valOf("amount"));
      var payload = {
        loan_product: prod,
        loan_amount: Number.isFinite(cleanAmt) ? String(cleanAmt) : valOf("amount"),
        employment_type: getSelectedEmployment(),
        applicant_name: valOf("name"),
        mobile: cleanPhone(valOf("phone")),
        email: valOf("email"),
        city: valOf("city"),
        monthly_income: valOf("income"),
        existing_emi: valOf("emi") || "0",
        consent: true,
        additional_notes: valOf("additional_notes"),
        property_details: {
          property_status: valOf("propertyStatus") || valOf("cm_ownership"),
          property_type: valOf("property_type"),
          property_location: valOf("property_location"),
          property_value: valOf("property_value"),
          loan_purpose: valOf("loan_purpose")
        },
        existing_loan_details: {
          organization_name: valOf("organization_name"),
          work_experience: valOf("work_experience"),
          existing_lender: valOf("existing_lender"),
          current_rate: valOf("current_rate"),
          existing_bt_emi: valOf("existing_bt_emi"),
          remaining_tenure: valOf("remaining_tenure"),
          existing_mortgage_details: valOf("existing_loan_details")
        }
      };

      submitEnquiryPayload(payload, "Unable to submit enquiry right now.")
        .then(function (outcome) {
          isSubmitted = true;

          eligibilityForm.querySelectorAll("[data-step]").forEach(function (panel) {
            panel.hidden = true;
          });
          var progress = eligibilityForm.querySelector(".progress");
          if (progress) progress.hidden = true;

          renderEnquiryConfirmation(eligibilityForm, outcome, prod, payload);
        })
        .catch(function (err) {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = originalBtnText;
          }
          renderEnquiryError(
            errBanner,
            err,
            "If the server is currently unavailable, please call 8072294235 or use the WhatsApp enquiry button below."
          );
        });
    });

    var resetBtn = eligibilityForm.querySelector("[data-reset]");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        eligibilityForm.reset();
        isSubmitted = false;
        var submitBtn = eligibilityForm.querySelector('[type="submit"]');
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Submit Loan Inquiry \u2192";
        }
        var successBox = eligibilityForm.querySelector(".form-success");
        if (successBox) successBox.classList.remove("is-visible");
        var progress = eligibilityForm.querySelector(".progress");
        if (progress) progress.hidden = false;
        eligibilityForm.querySelectorAll(".form-row").forEach(clearRowError);
        updateWizardDynamicFields();
        setStep(1);
      });
    }

    setStep(1);
  }

  /* --------------------------------------------------------------------------
     5B. Inline Product & Contact Enquiry Forms ([data-product-enquiry])
     -------------------------------------------------------------------------- */
  document.querySelectorAll("[data-product-enquiry]").forEach(function (form) {
    var productName = form.getAttribute("data-product-name") || "General Enquiry";

    // Dynamic employment label handler (e.g. Personal Loan)
    var empSwitch = form.querySelector("[data-emp-switch]");
    if (empSwitch) {
      var updateEmpLabels = function () {
        var empVal = empSwitch.value;
        var orgLbl = form.querySelector("[data-dynamic-org-label]");
        var expLbl = form.querySelector("[data-dynamic-exp-label]");
        if (orgLbl) {
          if (empVal === "Salaried") orgLbl.textContent = "Company Name *";
          else if (empVal === "Self-Employed Professional") orgLbl.textContent = "Practice / Firm Name *";
          else orgLbl.textContent = "Business Name *";
        }
        if (expLbl) {
          expLbl.textContent = empVal === "Salaried" ? "Work Experience (Years) *" : "Business / Practice Experience (Years) *";
        }
      };
      empSwitch.addEventListener("change", updateEmpLabels);
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var errBanner = form.querySelector("[data-form-error]");
      if (errBanner) {
        errBanner.style.display = "none";
        errBanner.textContent = "";
      }

      var valid = true;
      form.querySelectorAll(".form-row").forEach(function (row) {
        clearRowError(row);
        var field = row.querySelector("input, select, textarea");
        if (!field) return;

        if (field.type === "checkbox") {
          if (field.hasAttribute("required") && !field.checked) {
            valid = false;
            showRowError(row, "Consent is required to submit this enquiry.");
          }
          return;
        }

        var val = String(field.value || "").trim();
        if (field.hasAttribute("required") && val.length === 0) {
          valid = false;
          showRowError(row, "This field is required.");
          return;
        }

        if (field.name === "mobile" && val.length > 0 && !/^[6-9]\d{9}$/.test(cleanPhone(val))) {
          valid = false;
          showRowError(row, "Enter a valid 10-digit Indian mobile number.");
        }

        if (field.name === "email" && val.length > 0 && !isValidEmail(val)) {
          valid = false;
          showRowError(row, "Enter a valid email address.");
        }

        if (field.name === "loan_amount" && val.length > 0) {
          var amtNum = parseNumericInput(val);
          var minAmt = Number(field.getAttribute("data-min-amount"));
          var maxAmt = Number(field.getAttribute("data-max-amount"));
          var unrestrictedComm = field.getAttribute("data-unrestricted-commercial") === "true";

          if (!Number.isFinite(amtNum) || amtNum <= 0) {
            valid = false;
            showRowError(row, "Please enter a valid numeric loan amount.");
          } else if (Number.isFinite(minAmt) && minAmt > 0 && amtNum < minAmt) {
            valid = false;
            showRowError(row, "Minimum amount for this enquiry is " + formatINR(minAmt) + ".");
          } else if (!unrestrictedComm && Number.isFinite(maxAmt) && maxAmt > 0 && amtNum > maxAmt) {
            valid = false;
            showRowError(row, "Maximum confirmed amount for " + productName + " is " + formatINR(maxAmt) + ".");
          }
        }
      });

      if (!valid) return;

      var submitBtn = form.querySelector('[type="submit"]');
      var origLabel = submitBtn ? submitBtn.textContent : "Submit";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Submitting...";
      }

      var fVal = function (n) {
        var el = form.elements[n];
        return el ? String(el.value || "").trim() : "";
      };

      var rawLoanAmt = fVal("loan_amount");
      var parsedLoanAmt = rawLoanAmt ? parseNumericInput(rawLoanAmt) : NaN;
      var payload = {
        loan_product: productName,
        applicant_name: fVal("applicant_name"),
        mobile: cleanPhone(fVal("mobile")),
        email: fVal("email"),
        employment_type: fVal("employment_type") || "Not Specified",
        monthly_income: fVal("monthly_income") || "0",
        loan_amount: Number.isFinite(parsedLoanAmt) ? String(parsedLoanAmt) : rawLoanAmt,
        city: fVal("city") || fVal("property_location"),
        existing_emi: fVal("existing_emi") || "0",
        consent: true,
        additional_notes: fVal("additional_notes"),
        property_details: {
          property_type: fVal("property_type"),
          property_location: fVal("property_location"),
          property_value: fVal("property_value"),
          property_status: fVal("property_status"),
          loan_purpose: fVal("loan_purpose")
        },
        existing_loan_details: {
          organization_name: fVal("organization_name") || fVal("business_name"),
          work_experience: fVal("work_experience"),
          existing_lender: fVal("existing_lender"),
          current_rate: fVal("current_rate"),
          remaining_tenure: fVal("remaining_tenure"),
          existing_loan_details: fVal("existing_loan_details")
        }
      };

      submitEnquiryPayload(payload, "Unable to store your enquiry right now.")
        .then(function (outcome) {
          form.querySelectorAll(".grid-2, .form-row, .consent").forEach(function (el) {
            if (!el.closest(".form-success")) el.style.display = "none";
          });
          if (submitBtn && submitBtn.parentElement) submitBtn.parentElement.style.display = "none";

          renderEnquiryConfirmation(form, outcome, productName, payload);
        })
        .catch(function (err) {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = origLabel;
          }
          renderEnquiryError(
            errBanner,
            err,
            "If the server is offline, please call 8072294235 or connect via WhatsApp directly."
          );
        });
    });

    var resetBtn = form.querySelector("[data-enquiry-reset]");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        form.reset();
        form.querySelectorAll(".grid-2, .form-row, .consent").forEach(function (el) {
          el.style.display = "";
        });
        var submitBtn = form.querySelector('[type="submit"]');
        if (submitBtn) {
          submitBtn.disabled = false;
          if (submitBtn.parentElement) submitBtn.parentElement.style.display = "";
        }
        var successBox = form.querySelector(".form-success");
        if (successBox) successBox.classList.remove("is-visible");
        form.querySelectorAll(".form-row").forEach(clearRowError);
      });
    }
  });

  /* ==========================================================================
     6. Language Switcher (EN / TA)
     ========================================================================== */
  var translations = {
    // Nav & Common
    "nav_home": { en: "Home", ta: "முகப்பு" },
    "nav_homeloan": { en: "Home Loan", ta: "வீட்டுக் கடன்" },
    "nav_lap": { en: "Loan Against Property", ta: "சொத்து கடன்" },
    "nav_products": { en: "Loan Products", ta: "கடன் சேவைகள்" },
    "nav_calc": { en: "Calculators", ta: "கணிப்பான்கள்" },
    "nav_apply": { en: "Check Eligibility", ta: "தகுதி சரிபார்ப்பு" },
    "nav_apply_now": { en: "Apply Now", ta: "விண்ணப்பிக்க" },
    "nav_about": { en: "About Us", ta: "எங்களைப் பற்றி" },
    "nav_contact": { en: "Contact", ta: "தொடர்புக்கு" },
    "nav_terms": { en: "Terms &amp; Conditions", ta: "விதிமுறைகள் &amp; நிபந்தனைகள்" },
    "nav_cat_home": { en: "Home Finance", ta: "வீடு &amp; சொத்து நிதி" },
    "nav_cat_personal": { en: "Personal Finance", ta: "தனிநபர் நிதி" },
    "nav_personal": { en: "Personal Loan", ta: "தனிநபர் கடன்" },
    "nav_cat_bt": { en: "Balance Transfer", ta: "பேலன்ஸ் டிரான்ஸ்ஃபர்" },
    "nav_hl_bt": { en: "Home Loan Balance Transfer", ta: "வீட்டுக் கடன் பேலன்ஸ் டிரான்ஸ்ஃபர்" },
    "nav_lap_bt": { en: "LAP Balance Transfer", ta: "LAP பேலன்ஸ் டிரான்ஸ்ஃபர்" },
    "nav_cat_comm": { en: "Commercial Finance", ta: "வணிக நிதி" },
    "nav_comm_purchase": { en: "Commercial Property Purchase", ta: "வணிக சொத்து கொள்முதல்" },
    "nav_comm_mortgage": { en: "Commercial Mortgage", ta: "வணிக அடமானக் கடன்" },
    "nav_view_all_prod": { en: "View All 7 Loan Products &rarr;", ta: "அனைத்து 7 கடன் வகைகளையும் காண்க &rarr;" },
    "btn_call": { en: "Call Now", ta: "அழைக்கவும்" },
    "btn_call_num": { en: "Call Now: 8072294235", ta: "அழைக்கவும்: 8072294235" },
    "topbar_tag": { en: "Call now for quick approval", ta: "விரைவான ஒப்புதலுக்கு உடனடியாக அழைக்கவும்" },

    // Index Hero
    "hero_eyebrow": { en: "BKL Association &bull; Mortgage &amp; Loan Advisory", ta: "பிகேஎல் அசோசியேஷன் &bull; கடன் ஆலோசனை சேவை" },
    "hero_title": { en: "Your Goals | Our Support | Better Tomorrow", ta: "உங்கள் இலக்குகள் | எங்கள் ஆதரவு | சிறந்த எதிர்காலம்" },
    "hero_copy": { en: "Explore Home Loan and Loan Against Property options with guidance tailored to your financial needs.", ta: "உங்கள் நிதித் தேவைகளுக்கு ஏற்ப வடிவமைக்கப்பட்ட வழிகாட்டுதலுடன் வீட்டுக் கடன் மற்றும் சொத்து மீதான கடன் விருப்பங்களை அறியுங்கள்." },
    "pill_hl": { en: "Home Loan: ₹5 Lakhs to ₹5 Crores", ta: "வீட்டுக் கடன்: ₹5 லட்சம் முதல் ₹5 கோடி வரை" },
    "pill_lap": { en: "LAP: ₹5 Lakhs to ₹1.25 Crores", ta: "சொத்துக் கடன்: ₹5 லட்சம் முதல் ₹1.25 கோடி வரை" },
    "pill_itr": { en: "Without ITR &amp; GST Options*", ta: "ITR &amp; GST இன்றி கடன் பெறும் வசதி*" },
    "pill_plan": { en: "Home Loan: Plan Not Required*", ta: "வீட்டுக் கடன்: பிளான் தேவையில்லை*" },
    "hero_note": { en: "CALL NOW FOR QUICK APPROVAL", ta: "விரைவான ஒப்புதலுக்கு உடனடியாக அழைக்கவும்" },
    "hero_disclaimer": { en: "*Subject to lender requirements, verification, and applicant eligibility. Loan approval is not guaranteed.", ta: "*வங்கி/நிறுவன விதிமுறைகள், சரிபார்ப்பு மற்றும் தகுதிக்கு உட்பட்டது. கடன் ஒப்புதல் உத்தரவாதமில்லை." },
    "btn_check": { en: "Check Your Eligibility &rarr;", ta: "உங்கள் தகுதியை சரிபார்க்கவும் &rarr;" },

    // Loan Products
    "prod_eyebrow": { en: "Our Loan Solutions", ta: "எங்கள் கடன் தீர்வுகள்" },
    "prod_title": { en: "Tailored Financing for Every Goal", ta: "ஒவ்வொரு இலக்குக்கும் ஏற்ற நிதித் தீர்வுகள்" },
    "prod_lead": { en: "Compare our primary loan offerings designed to assist both salaried and self-employed applicants in Tamil Nadu.", ta: "தமிழ்நாட்டில் மாத சம்பளம் பெறுவோர் மற்றும் தொழில் செய்வோருக்கான எங்கள் கடன் சேவைகளை ஒப்பிடுங்கள்." },
    "hl_tag": { en: "Purchase &bull; Construction &bull; Plot", ta: "வீடு வாங்குதல் &bull; கட்டுதல் &bull; மனை" },
    "hl_title": { en: "Home Loan", ta: "வீட்டுக் கடன்" },
    "hl_amount": { en: "₹5 Lakhs to ₹5 Crores", ta: "₹5 லட்சம் முதல் ₹5 கோடி வரை" },
    "hl_desc": { en: "Available without ITR &amp; GST for eligible profiles &bull; Approved building plan not required.", ta: "ITR &amp; GST இன்றி கடன் பெறும் வாய்ப்பு &bull; அப்ரூவ்டு பிளான் தேவையில்லை." },
    "hl_li1": { en: "Purchase of ready, under-construction, or resale homes", ta: "புதிய அல்லது கட்டப்பட்டு வரும் வீடுகள் வாங்குதல்" },
    "hl_li2": { en: "Self-construction and home improvement options", ta: "சுய கட்டுமானம் மற்றும் வீடு புதுப்பித்தல் கடன்" },
    "hl_li3": { en: "Tenures extending up to 20 to 30 years (lender dependent)", ta: "20 முதல் 30 ஆண்டுகள் வரை நீண்ட தவணைக்காலம்" },
    "hl_btn": { en: "Explore Home Loans &rarr;", ta: "வீட்டுக் கடன் விவரங்கள் &rarr;" },

    "lap_tag": { en: "Mortgage &bull; Business &bull; Personal", ta: "அடமானம் &bull; வணிகம் &bull; தனிநபர்" },
    "lap_title": { en: "Loan Against Property (LAP)", ta: "சொத்து மீதான கடன் (LAP)" },
    "lap_amount": { en: "₹5 Lakhs to ₹1.25 Crores", ta: "₹5 லட்சம் முதல் ₹1.25 கோடி வரை" },
    "lap_desc": { en: "Unlock funds against residential or commercial property &bull; Options without ITR &amp; GST.", ta: "குடியிருப்பு அல்லது வணிக சொத்து மூலம் அதிக நிதி &bull; ITR &amp; GST இன்றி கடன் பெறும் வசதி." },
    "lap_li1": { en: "Secured borrowing against titled property ownership", ta: "பட்டா மற்றும் மூலப்பத்திரம் உள்ள சொத்துகளுக்கு கடன்" },
    "lap_li2": { en: "Fund business expansion, education, or medical needs", ta: "வணிக விரிவாக்கம், கல்வி அல்லது மருத்துவத் தேவைகளுக்கு" },
    "lap_li3": { en: "Retain full ownership and continued occupancy of the property", ta: "சொத்தின் முழு உரிமையையும் நீங்களே வைத்திருக்கலாம்" },
    "lap_btn": { en: "Explore LAP Options &rarr;", ta: "சொத்துக் கடன் விவரங்கள் &rarr;" },

    // Calculator Section
    "calc_eyebrow": { en: "Planning &amp; Analysis", ta: "கடன் திட்டமிடல் &amp; ஆய்வு" },
    "calc_title": { en: "Interactive Loan Planning Tools", ta: "கடன் திட்டமிடல் கருவிகள்" },
    "calc_lead": { en: "Estimate your monthly installments, assess your repayment affordability, and compare hypothetical borrowing scenarios before you apply.", ta: "விண்ணப்பிக்கும் முன் உங்கள் மாதாந்திர தவணையை (EMI) கணக்கிட்டு திட்டமிடுங்கள்." },
    "calc_tab1": { en: "1. Home Loan EMI Calculator", ta: "1. வீட்டுக் கடன் EMI கணிப்பான்" },
    "calc_tab2": { en: "2. Affordability Estimator", ta: "2. கடன் வாங்கும் திறன் கணிப்பான்" },
    "calc_tab3": { en: "3. Scenario Comparison", ta: "3. ஒப்பீட்டு ஆய்வு" },

    // Advantages Section
    "adv_eyebrow": { en: "Client Advantages", ta: "வாடிக்கையாளர் நன்மைகள்" },
    "adv_title": { en: "Key Borrowing Advantages", ta: "எங்கள் முக்கிய கடன் நன்மைகள்" },
    "adv_lead": { en: "All loan features, rates, and relationship benefits are qualified according to individual applicant eligibility and participating lender policy.", ta: "அனைத்து கடன் அம்சங்கள் மற்றும் வட்டி விகிதங்கள் தகுதிக்கு உட்பட்டவை." },
    "adv_c1_h": { en: "Competitive Interest Rates", ta: "குறைந்த வட்டி விகிதங்கள்" },
    "adv_c1_p": { en: "Assistance in exploring competitive market rates based on your verified income, credit rating, and property appraisal.", ta: "உங்கள் வருமானம் மற்றும் கிரெடிட் ஸ்கோர் அடிப்படையில் சிறந்த வட்டி விகிதங்களைப் பெற வழிகாட்டுகிறோம்." },
    "adv_c2_h": { en: "Higher Loan Amount", ta: "அதிகபட்ச கடன் தொகை" },
    "adv_c2_p": { en: "Financing ranges up to ₹5 Crores for Home Loans and up to ₹1.25 Crores for Loan Against Property, subject to assessment.", ta: "வீட்டுக் கடனுக்கு ₹5 கோடி வரையிலும், சொத்துக் கடனுக்கு ₹1.25 கோடி வரையிலும் நிதி உதவி." },
    "adv_c3_h": { en: "Flexible Tenure Options", ta: "நெகிழ்வான தவணைக்காலம்" },
    "adv_c3_p": { en: "Structured repayment tenures up to 20 to 30 years to help optimize your monthly EMI and household cash flow.", ta: "மாதாந்திர EMI சுமையை குறைக்க 20 முதல் 30 ஆண்டுகள் வரை நீண்ட கால தவணை வாய்ப்புகள்." },
    "adv_c4_h": { en: "Dedicated Relationship Manager", ta: "பிரத்யேக வாடிக்கையாளர் மேலாளர்" },
    "adv_c4_p": { en: "Direct, personalized guidance from start to disbursement inquiry, answering your queries at 8072294235.", ta: "துவக்கம் முதல் கடன் பட்டுவாடா வரை நேரடி மற்றும் தனிப்பயனாக்கப்பட்ட ஆலோசனை (8072294235)." },

    // Process Section
    "proc_eyebrow": { en: "Trust &amp; Transparency", ta: "நம்பகத்தன்மை &amp; வெளிப்படைத்தன்மை" },
    "proc_title": { en: "How Our Inquiry Process Works", ta: "எங்கள் நடைமுறை எவ்வாறு செயல்படுகிறது" },
    "proc_lead": { en: "We believe in complete transparency. Here is how BKL Association assists you throughout your loan inquiry journey.", ta: "நாங்கள் முழுமையான வெளிப்படைத்தன்மையை வழங்குகிறோம். உங்கள் கடன் நடைமுறையில் நாங்கள் இவ்வாறு உதவுகிறோம்." },
    "proc_s1_h": { en: "Share Initial Inquiry", ta: "விவரங்களை பகிரவும்" },
    "proc_s1_p": { en: "Tell us your loan requirements and property profile via our online form or directly by calling 8072294235.", ta: "உங்கள் கடன் தேவை மற்றும் சொத்து விவரங்களை இணைய படிவம் அல்லது 8072294235 மூலம் பகிரவும்." },
    "proc_s2_h": { en: "Consultation &amp; Review", ta: "ஆலோசனை &amp; மதிப்பாய்வு" },
    "proc_s2_p": { en: "We review your monthly budget, repayment capacity, and explore suitable lender parameters.", ta: "உங்கள் மாதாந்திர பட்ஜெட் மற்றும் திருப்பிச் செலுத்தும் திறனை நாங்கள் மதிப்பாய்வு செய்கிறோம்." },
    "proc_s3_h": { en: "Document Preparation", ta: "ஆவணங்கள் தயாரித்தல்" },
    "proc_s3_p": { en: "Gather your KYC, income proofs, bank statements, and property title papers with our guidance.", ta: "எங்கள் வழிகாட்டுதலுடன் தேவையான வருமான மற்றும் சொத்து ஆவணங்களை தயார் செய்யுங்கள்." },
    "proc_s4_h": { en: "Lender Assessment", ta: "வங்கி மதிப்பீடு &amp; ஒப்புதல்" },
    "proc_s4_p": { en: "The lending institution conducts legal verification, credit underwriting, and final sanction decisions.", ta: "வங்கி அல்லது நிதி நிறுவனம் சட்ட சரிபார்ப்பு மற்றும் இறுதி கடன் ஒப்புதலை வழங்குகிறது." },

    // Pillars
    "tp_1_h": { en: "What You Need to Prepare", ta: "தேவையான ஆவணங்கள்" },
    "tp_1_p": { en: "Keep your PAN, Aadhaar, recent 6 months bank statements, and salary slips or business books accessible for rapid preliminary evaluation.", ta: "பான், ஆதார், 6 மாத வங்கி கணக்கு அறிக்கை, மற்றும் வருமான ஆவணங்களை தயாராக வைத்திருக்கவும்." },
    "tp_2_h": { en: "How Eligibility Varies", ta: "தகுதி எவ்வாறு தீர்மானிக்கப்படுகிறது" },
    "tp_2_p": { en: "Credit score, existing EMI commitments, property age, legal title clearance, and age of applicant all influence lender approval decisions.", ta: "சிபில் ஸ்கோர், முந்தைய கடன்கள், சொத்தின் சட்டப்பூர்வ தகுதி ஆகியவை ஒப்புதலை தீர்மானிக்கின்றன." },
    "tp_3_h": { en: "Repayment Affordability Matters", ta: "திருப்பிச் செலுத்தும் திறன் முக்கியம்" },
    "tp_3_p": { en: "Securing a loan should empower your future, not strain your monthly household budget. We help you choose realistic loan sizes.", ta: "கடன் பெறுவது உங்கள் குடும்ப பட்ஜெட்டை பாதிக்காத வகையில் சரியான தொகையை தேர்ந்தெடுக்க உதவுகிறோம்." },

    // CTA Band
    "cta_title": { en: "Check Your Home Loan Eligibility Today!", ta: "இன்றே உங்கள் கடன் தகுதியை சரிபார்க்கவும்!" },
    "cta_desc": { en: "Take the first step toward your dream home or unlock the value of your property today with expert guidance.", ta: "உங்கள் கனவு இல்லத்தை நோக்கிய முதல் அடியை நிபுணர்களின் வழிகாட்டுதலுடன் இன்றே தொடங்குங்கள்." },
    "cta_btn": { en: "CHECK YOUR ELIGIBILITY &rarr;", ta: "உங்கள் தகுதியை சரிபார்க்கவும் &rarr;" },

    // Footer
    "footer_desc": { en: "Professional loan advisory and inquiry assistance for Home Loans and Loans Against Property across Tamil Nadu.", ta: "தமிழ்நாடு முழுவதும் வீட்டுக் கடன் மற்றும் சொத்து மீதான கடன்களுக்கான தொழில்முறை ஆலோசனை சேவை." },
    "footer_pages": { en: "Pages", ta: "பக்கங்கள்" },
    "footer_comp_h": { en: "Compliance", ta: "விதிமுறை இணக்கம்" },
    "footer_comp_p": { en: "BKL Association assists clients with loan inquiries and application preparation. Final loan sanctions and interest terms are determined exclusively by participating lenders.", ta: "பிகேஎல் அசோசியேஷன் கடன் விண்ணப்ப தயாரிப்புக்கு மட்டுமே வழிகாட்டுகிறது. இறுதி கடன் ஒப்புதல் வங்கிகளால் மட்டுமே தீர்மானிக்கப்படுகிறது." },
    "footer_tag": { en: "QUICK APPROVAL &bull; MINIMUM DOCUMENTATION &bull; HASSLE FREE PROCESS", ta: "விரைவான ஒப்புதல் &bull; குறைந்த ஆவணங்கள் &bull; எளிமையான நடைமுறை" },
    "footer_terms": { en: "*Terms &amp; Conditions Apply.", ta: "*விதிமுறைகள் மற்றும் நிபந்தனைகளுக்கு உட்பட்டது." },

    // About Page
    "about_eyebrow": { en: "About BKL Association", ta: "பிகேஎல் அசோசியேஷன் பற்றி" },
    "about_title": { en: "Dedicated Mortgage &amp; Loan Advisory", ta: "அர்ப்பணிப்புமிக்க அடமான &amp; கடன் ஆலோசனை சேவை" },
    "about_copy": { en: "Assisting families and business owners across Tamil Nadu with transparent, structured borrowing guidance.", ta: "தமிழ்நாடு முழுவதும் வெளிப்படையான, கட்டமைக்கப்பட்ட கடன் வழிகாட்டுதலுடன் குடும்பங்களுக்கும் வணிகர்களுக்கும் உதவுகிறோம்." },
    "about_m1_h": { en: "Our Advisory Mission", ta: "எங்கள் சேவை நோக்கம்" },
    "about_m2_h": { en: "Our Core Principles", ta: "எங்கள் அடிப்படைக் கொள்கைகள்" },

    // Home Loan Page
    "hl_page_eyebrow": { en: "Product Overview &bull; Housing Finance", ta: "சேவை கண்ணோட்டம் &bull; வீட்டுக் கடன்" },
    "hl_page_title": { en: "Make Your Dream Home a Reality", ta: "உங்கள் கனவு இல்லத்தை நனவாக்குங்கள்" },
    "hl_page_copy": { en: "Home Loan assistance from ₹5 Lakhs to ₹5 Crores. Options without ITR &amp; GST available &bull; Approved building plan not required for eligible properties.", ta: "வீட்டுக் கடன் ₹5 லட்சம் முதல் ₹5 கோடி வரை. ITR &amp; GST இன்றியும், அப்ரூவ்டு பிளான் இன்றியும் கடன் பெறும் வாய்ப்பு." },

    // LAP Page
    "lap_page_eyebrow": { en: "Property-Backed Financing", ta: "சொத்து பிணைய நிதி" },
    "lap_page_title": { en: "Unlock the Value of Your Property", ta: "உங்கள் சொத்தின் மதிப்பை முழுமையாக பயன்படுத்துங்கள்" },
    "lap_page_copy": { en: "Loan Against Property from ₹5 Lakhs to ₹1.25 Crores. Monetize the built-up equity in your residential or commercial asset with options without ITR &amp; GST.", ta: "சொத்து மீதான கடன் ₹5 லட்சம் முதல் ₹1.25 கோடி வரை. ITR &amp; GST இன்றியும் கடன் பெறும் வாய்ப்பு." },

    // Apply Page
    "apply_page_eyebrow": { en: "Eligibility Inquiry &bull; 3-Step Wizard", ta: "தகுதி மதிப்பீடு &bull; 3 எளிய படிகள்" },
    "apply_page_title": { en: "Check Your Loan Eligibility", ta: "உங்கள் கடன் தகுதியை சரிபார்க்கவும்" },
    "apply_page_copy": { en: "Complete this simple 3-step initial inquiry to explore loan options tailored to your income and financial profile. No paperwork upload is required at this stage.", ta: "உங்கள் வருமானம் மற்றும் நிதி விவரங்களின்படி கடன் பெற இந்த 3 எளிய படிநிலைகளை பூர்த்தி செய்யுங்கள்." },

    // Contact Page
    "contact_page_eyebrow": { en: "Direct Communication", ta: "நேரடி தொடர்பு" },
    "contact_page_title": { en: "Customer Inquiry Helpline", ta: "வாடிக்கையாளர் உதவி மையம்" },
    "contact_page_copy": { en: "Speak directly with our loan advisory specialists across Tamil Nadu. Reach us at 8072294235 for structured guidance.", ta: "தமிழ்நாட்டில் எங்கள் கடன் ஆலோசனை நிபுணர்களுடன் நேரடியாக தொடர்பு கொள்ள 8072294235 என்ற எண்ணை அழைக்கவும்." },
    "contact_card_h": { en: "Direct Advisory Helpline", ta: "நேரடி ஆலோசனை உதவி மையம்" },
    "contact_card_p": { en: "Call, WhatsApp, or email our team during service hours across Tamil Nadu.", ta: "தமிழ்நாடு முழுவதும் எங்கள் சேவை நேரங்களில் அழைக்கவும், WhatsApp செய்யவும் அல்லது மின்னஞ்சல் அனுப்பவும்." },
    "contact_form_h": { en: "Send a Direct Enquiry", ta: "நேரடி விசாரணையை அனுப்பவும்" },
    "contact_form_p": { en: "Have questions on loan eligibility, balance transfers, or commercial finance? Submit your request below.", ta: "கடன் தகுதி, பேலன்ஸ் டிரான்ஸ்ஃபர் அல்லது வணிக நிதி குறித்து கேள்விகள் உள்ளதா? கீழே விண்ணப்பிக்கவும்." },

    // Common Badges, CTAs & Home 7-Product Showcase
    "btn_learn_more": { en: "Learn More", ta: "மேலும் அறிய" },
    "btn_view_catalog": { en: "View Full Catalogue &rarr;", ta: "முழு பட்டியலைக் காண்க &rarr;" },
    "btn_enquire_now": { en: "Enquire Now &rarr;", ta: "விண்ணப்பிக்க &rarr;" },
    "btn_full_wizard": { en: "Full Eligibility Wizard", ta: "முழு தகுதி படிவம்" },
    "btn_whatsapp": { en: "WhatsApp Us", ta: "WhatsApp செய்யவும்" },
    "btn_try_bt_calc": { en: "Try Comparison Calculator", ta: "ஒப்பீட்டு கணிப்பானை முயற்சிக்கவும்" },
    "btn_wa_followup": { en: "Continue on WhatsApp", ta: "WhatsApp-ல் தொடரவும்" },
    "btn_new_enquiry": { en: "Start a New Inquiry", ta: "புதிய விசாரணையைத் தொடங்கவும்" },
    "home_more_eyebrow": { en: "Expanded Financial Advisory", ta: "விரிவாக்கப்பட்ட நிதி ஆலோசனை" },
    "home_more_title": { en: "Personal, Balance Transfer &amp; Commercial Loan Solutions", ta: "தனிநபர், பேலன்ஸ் டிரான்ஸ்ஃபர் &amp; வணிக கடன் தீர்வுகள்" },
    "home_pl_short": { en: "Unsecured funding options for salaried employees, self-employed professionals, and business owners.", ta: "சம்பளம் பெறுவோர், சுயதொழில் நிபுணர்கள் மற்றும் வணிக உரிமையாளர்களுக்கான தனிநபர் கடன்." },
    "bt_no_cap": { en: "Subject to lender eligibility &amp; outstanding balance", ta: "கடன் வழங்கும் நிறுவன தகுதி &amp; நிலுவைத் தொகைக்கு உட்பட்டது" },
    "home_hlbt_short": { en: "Explore transferring your existing home loan to compare EMI and indicative interest options.", ta: "உங்கள் தற்போதைய வீட்டுக் கடனை மாற்றி EMI மற்றும் வட்டி விருப்பங்களை ஒப்பிடலாம்." },
    "home_lapbt_short": { en: "Review options to refinance an existing Loan Against Property with revised repayment structures.", ta: "உங்கள் தற்போதைய சொத்துக் கடனை மறுநிதியளிப்பு செய்வதற்கான விருப்பங்களை ஆராயுங்கள்." },
    "comm_contact_amount": { en: "Contact for Loan Amount &amp; Eligibility.", ta: "கடன் தொகை மற்றும் தகுதிக்கு தொடர்பு கொள்ளவும்." },
    "home_cpp_short": { en: "Financing assistance for eligible commercial shops, office spaces, and business buildings.", ta: "வணிக கடைகள், அலுவலகங்கள் மற்றும் வணிக கட்டிடங்கள் வாங்குவதற்கான நிதி உதவி." },
    "home_cm_short": { en: "Explore mortgage finance against owned commercial premises based on valuation and eligibility.", ta: "சொந்த வணிக சொத்தின் மதிப்பீடு மற்றும் தகுதியின் அடிப்படையில் அடமான நிதி." },
    "home_all_short": { en: "Compare key criteria, document checklists, and transparent advisory disclosures side by side.", ta: "அனைத்து 7 கடன்களின் தகுதி மற்றும் ஆவண விவரங்களை அருகருகே ஒப்பிட்டுப் பாருங்கள்." },
    "cat_hl_desc": { en: "Purchase ready homes, construct on owned land, or renovate residential property with options without mandatory ITR, GST, or approved building plan where eligible.", ta: "வீடு வாங்குதல், கட்டுதல் அல்லது புதுப்பித்தலுக்கு ₹5 லட்சம் – ₹5 கோடி வரை வீட்டுக் கடன்." },
    "cat_lap_desc": { en: "Leverage built-up residential or commercial property equity for business or personal needs. Subject to valuation and collateral repayment obligations.", ta: "குடியிருப்பு அல்லது வணிக சொத்தின் மீது ₹5 லட்சம் – ₹1.25 கோடி வரை சொத்துக் கடன்." },
    "enq_eyebrow": { en: "Request Advisory Callback", ta: "ஆலோசனை அழைப்பைப் பெற" },
    "enq_lead": { en: "Submit your details below to receive a unique Enquiry Reference ID and structured guidance.", ta: "தனித்துவமான விசாரணை குறிப்பு எண்ணை (Reference ID) பெற உங்கள் விவரங்களைக் கீழே சமர்ப்பிக்கவும்." },
    "elig_eyebrow": { en: "Qualification Overview", ta: "தகுதி விவரங்கள்" },
    "docs_eyebrow": { en: "Checklist Overview", ta: "ஆவணப் பட்டியல்" },
    "faq_eyebrow": { en: "Common Questions", ta: "அடிக்கடி கேட்கப்படும் கேள்விகள்" },
    "bt_calc_eyebrow": { en: "Indicative Estimator", ta: "மாதிரி ஒப்பீட்டுக் கணிப்பான்" },
    "bt_calc_lead": { en: "Compare your current monthly EMI and remaining interest cost against a hypothetical transfer rate.", ta: "தற்போதைய EMI மற்றும் வட்டிச் செலவை மாதிரி புதிய வட்டி விகிதத்துடன் ஒப்பிடுங்கள்." },

    // Apply Wizard Page
    "apply_success_h": { en: "Enquiry Submitted Successfully!", ta: "விசாரணை வெற்றிகரமாக சமர்ப்பிக்கப்பட்டது!" },
    "apply_success_p": { en: "Your loan enquiry has been recorded securely with BKL Association. Keep your Enquiry Reference ID below for follow-up:", ta: "உங்கள் கடன் விசாரணை பாதுகாப்பாகப் பதிவு செய்யப்பட்டது. தொடர் நடவடிக்கைக்கு உங்கள் குறிப்பு எண்ணைச் சேமிக்கவும்:" },
    "apply_step1_h": { en: "Step 1: Select Loan Product &amp; Requirements", ta: "படி 1: கடன் வகை &amp; தேவைகளைத் தேர்ந்தெடுக்கவும்" },
    "apply_select_prod": { en: "Select Financial Product *", ta: "நிதி தயாரிப்பைத் தேர்ந்தெடுக்கவும் *" },
    "apply_step2_h": { en: "Step 2: Applicant &amp; Loan Details", ta: "படி 2: விண்ணப்பதாரர் &amp; கடன் விவரங்கள்" },
    "apply_step3_h": { en: "Step 3: Review &amp; Submit Inquiry", ta: "படி 3: சரிபார்த்து சமர்ப்பிக்கவும்" },

    // Personal Loan Page
    "pl_page_eyebrow": { en: "Personal Finance &bull; Unsecured Loan", ta: "தனிநபர் நிதி &bull; பிணையில்லா கடன்" },
    "pl_page_title": { en: "Personal Loan Assistance", ta: "தனிநபர் கடன் ஆலோசனை" },
    "pl_page_copy": { en: "Explore collateral-free Personal Loan options from ₹5 Lakhs to ₹25 Lakhs tailored for salaried employees, self-employed professionals, and business owners across Tamil Nadu.", ta: "சம்பளம் பெறுவோர், சுயதொழில் நிபுணர்கள் மற்றும் வணிகர்களுக்கு ₹5 லட்சம் முதல் ₹25 லட்சம் வரை தனிநபர் கடன்." },
    "pl_pill_range": { en: "Loan Range: ₹5 Lakhs – ₹25 Lakhs", ta: "வரம்பு: ₹5 லட்சம் – ₹25 லட்சம்" },
    "pl_pill_prof": { en: "Salaried &amp; Self-Employed Eligible", ta: "சம்பளம் &amp; சுயதொழிலுக்கு" },
    "pl_pill_col": { en: "No Property Collateral Required", ta: "சொத்து அடமானம் தேவையில்லை" },
    "pl_card_tag": { en: "Quick Snapshot", ta: "விரைவு சுருக்கம்" },
    "pl_card_h": { en: "Personal Loan Highlights", ta: "தனிநபர் கடன் சிறப்பம்சங்கள்" },
    "pl_hl1": { en: "<strong>Loan Range:</strong> ₹5 Lakhs to ₹25 Lakhs based on income &amp; credit profile", ta: "<strong>கடன் வரம்பு:</strong> வருமானம் &amp; கிரெடிட் தகுதிக்கு ஏற்ப ₹5L – ₹25L" },
    "pl_hl2": { en: "<strong>Eligible Profiles:</strong> Salaried Employees, Self-Employed Professionals &amp; Business Owners", ta: "<strong>தகுதி:</strong> சம்பளம் பெறுவோர், நிபுணர்கள் &amp; வணிக உரிமையாளர்கள்" },
    "pl_hl3": { en: "<strong>Common Uses:</strong> Medical emergencies, wedding expenses, higher education, home renovation, or debt consolidation", ta: "<strong>பயன்பாடுகள்:</strong> மருத்துவம், திருமணம், கல்வி, வீடு புதுப்பித்தல்" },
    "pl_hl4": { en: "<strong>Subject to Assessment:</strong> Interest pricing and sanction limits depend strictly on lender policy", ta: "<strong>நிபந்தனை:</strong> வட்டி &amp; ஒப்புதல் வங்கி கொள்கைக்கு உட்பட்டது" },
    "pl_intro_eyebrow": { en: "Why Choose Personal Financing", ta: "தனிநபர் கடன் சிறப்புகள்" },
    "pl_intro_h": { en: "Flexible Funding for Personal Milestones", ta: "தனிப்பட்ட தேவைகளுக்கான நெகிழ்வான நிதி" },
    "pl_intro_p": { en: "A Personal Loan provides collateral-free financing assessed on your verifiable monthly income, credit repayment history, and employment or business stability.", ta: "சொத்து அடமானமின்றி வருமானம் மற்றும் கிரெடிட் வரலாற்றின் அடிப்படையில் வழங்கப்படும் நிதி." },
    "pl_b1_h": { en: "₹5 Lakhs to ₹25 Lakhs", ta: "₹5 லட்சம் முதல் ₹25 லட்சம் வரை" },
    "pl_b1_p": { en: "Structured loan amounts aligned with your net monthly income and existing EMI commitments.", ta: "உங்கள் மாதாந்திர வருமானம் மற்றும் EMI சுமைக்கு ஏற்ப கட்டமைக்கப்பட்ட கடன் தொகை." },
    "pl_b2_h": { en: "Salaried &amp; Self-Employed", ta: "சம்பளம் &amp; சுயதொழில்" },
    "pl_b2_p": { en: "Dedicated pathways for private/public sector employees, doctors, CAs, consultants, and MSME business owners.", ta: "நிறுவன ஊழியர்கள், மருத்துவர்கள், ஆலோசகர்கள் மற்றும் MSME வணிகர்களுக்கான தனிப் பாதை." },
    "pl_b3_h": { en: "Structured Repayment", ta: "திட்டமிட்ட திருப்பிச் செலுத்தல்" },
    "pl_b3_p": { en: "Plan fixed monthly EMIs comfortably across lender-approved repayment tenures without pledging property.", ta: "சொத்தை அடமானம் வைக்காமல் நிலையான மாதாந்திர EMI மூலம் எளிதாக திருப்பிச் செலுத்தலாம்." },
    "pl_calc_tag": { en: "Interactive Estimator", ta: "மாதிரி EMI கணிப்பான்" },
    "pl_calc_h": { en: "Personal Loan EMI Calculator (₹5 Lakhs – ₹25 Lakhs)", ta: "தனிநபர் கடன் EMI கணிப்பான் (₹5L – ₹25L)" },
    "pl_calc_p": { en: "Preview indicative monthly payments, total interest, and total repayment across tenures before applying.", ta: "விண்ணப்பிக்கும் முன் மாதாந்திர EMI மற்றும் மொத்த வட்டி மதிப்பீட்டைக் கணக்கிடுங்கள்." },
    "pl_elig_h": { en: "Personal Loan Eligibility Criteria", ta: "தனிநபர் கடன் தகுதி அளவுகோல்கள்" },
    "pl_e1": { en: "<strong>Age:</strong> 21 to 60 years (up to 65 years for certain self-employed profiles)", ta: "<strong>வயது:</strong> 21 முதல் 60 வயது வரை (சுயதொழிலுக்கு 65 வரை)" },
    "pl_e2": { en: "<strong>Employment Continuity:</strong> Stable salaried tenure or verifiable business/practice vintage", ta: "<strong>பணி/வணிக நிலைத்தன்மை:</strong> நிலையான பணி அல்லது வணிக அனுபவம்" },
    "pl_e3": { en: "<strong>Income &amp; FOIR:</strong> Adequate net monthly income after existing EMI commitments", ta: "<strong>வருமானம் &amp; FOIR:</strong> தற்போதைய EMI-க்குப் பிறகு போதுமான நிகர வருமானம்" },
    "pl_e4": { en: "<strong>Credit Profile:</strong> Healthy repayment track record (final underwriting lies with the lender)", ta: "<strong>கிரெடிட் வரலாறு:</strong> சிறந்த திருப்பிச் செலுத்தும் பதிவு (இறுதி முடிவு வங்கியுடையது)" },
    "pl_docs_h": { en: "Required Documents", ta: "தேவையான ஆவணங்கள்" },
    "pl_d1": { en: "<strong>Identity &amp; Address KYC:</strong> PAN Card, Aadhaar Card, and current residence proof", ta: "<strong>அடையாள &amp; முகவரி சான்று:</strong> பான், ஆதார் மற்றும் முகவரி சான்று" },
    "pl_d2": { en: "<strong>Salaried Income Proofs:</strong> Recent 3–6 months salary slips &amp; Form 16", ta: "<strong>சம்பள சான்று:</strong> 3–6 மாத சம்பள சீட்டு &amp; Form 16" },
    "pl_d3": { en: "<strong>Self-Employed / Business Proofs:</strong> Business registration, ITR / financials, and banking statements", ta: "<strong>வணிக சான்று:</strong> வணிகப் பதிவு, ITR மற்றும் வங்கி அறிக்கைகள்" },
    "pl_d4": { en: "<strong>Banking Track:</strong> Last 6–12 months primary bank account statement", ta: "<strong>வங்கி அறிக்கை:</strong> கடந்த 6–12 மாத வங்கி கணக்கு அறிக்கை" },
    "pl_proc_h": { en: "Application Process", ta: "விண்ணப்ப நடைமுறை" },
    "pl_p1_h": { en: "Submit Enquiry", ta: "விண்ணப்பத்தைச் சமர்ப்பிக்கவும்" },
    "pl_p1_p": { en: "Share your income, employment type, and loan requirement using the form below.", ta: "கீழே உள்ள படிவத்தில் உங்கள் வருமானம் மற்றும் கடன் தேவையைப் பகிரவும்." },
    "pl_p2_h": { en: "Eligibility Review", ta: "தகுதி மதிப்பாய்வு" },
    "pl_p2_p": { en: "Our advisory desk checks basic income and obligation alignment with lender norms.", ta: "எங்கள் ஆலோசகர்கள் வங்கி விதிமுறைகளுக்கு ஏற்ப உங்கள் தகுதியை ஆராய்வார்கள்." },
    "pl_p3_h": { en: "Document Checklist", ta: "ஆவண சரிபார்ப்பு" },
    "pl_p3_p": { en: "Prepare standard KYC, salary/business, and banking statements with clear guidance.", ta: "தேவையான KYC மற்றும் வருமான ஆவணங்களை வழிகாட்டுதலுடன் தயார் செய்யுங்கள்." },
    "pl_p4_h": { en: "Lender Decision", ta: "வங்கி ஒப்புதல் முடிவு" },
    "pl_p4_p": { en: "The lending institution conducts verification, underwriting, and final sanction.", ta: "வங்கி அல்லது நிதி நிறுவனம் சரிபார்த்து இறுதி கடன் ஒப்புதலை வழங்கும்." },
    "pl_form_h": { en: "Personal Loan Enquiry Form", ta: "தனிநபர் கடன் விசாரணை படிவம்" },
    "pl_faq_h": { en: "Personal Loan FAQs", ta: "தனிநபர் கடன் கேள்விகள்" },

    // Home Loan Balance Transfer Page
    "hlbt_eyebrow": { en: "Balance Transfer &bull; Home Finance", ta: "பேலன்ஸ் டிரான்ஸ்ஃபர் &bull; வீட்டுக் கடன்" },
    "hlbt_title": { en: "Home Loan Balance Transfer", ta: "வீட்டுக் கடன் பேலன்ஸ் டிரான்ஸ்ஃபர்" },
    "hlbt_copy": { en: "Explore transferring your existing home loan to another lender to compare monthly EMIs, remaining interest costs, and revised repayment tenures.", ta: "உங்கள் தற்போதைய வீட்டுக் கடனை மற்றொரு வங்கிக்கு மாற்றுவதன் மூலம் EMI மற்றும் வட்டி விருப்பங்களை ஒப்பிடுங்கள்." },
    "hlbt_p1": { en: "No Fixed Product Limit Published", ta: "நிலையான வரம்பு இல்லை" },
    "hlbt_p2": { en: "Includes Indicative Comparison Calculator", ta: "மாதிரி ஒப்பீட்டுக் கணிப்பானுடன்" },
    "hlbt_what_h": { en: "What is a Home Loan Balance Transfer?", ta: "வீட்டுக் கடன் பேலன்ஸ் டிரான்ஸ்ஃபர் என்றால் என்ன?" },
    "hlbt_what_p1": { en: "A Home Loan Balance Transfer allows existing borrowers to request shifting their unpaid home loan principal from their current bank or housing finance company to another participating lender offering revised repayment terms.", ta: "தற்போதைய வங்கியில் உள்ள நிலுவை வீட்டுக் கடனை வேறு வங்கிக்கு மாற்றி புதிய நிபந்தனைகளில் திருப்பிச் செலுத்தும் செயல்முறையாகும்." },
    "hlbt_what_p2": { en: "Customers typically explore a transfer to evaluate potential interest cost differences, adjust monthly EMI outflow, or align remaining tenure with changing income plans.", ta: "சாத்தியமான வட்டி மாற்றம், EMI குறைப்பு அல்லது தவணைக்கால மாற்றத்தை மதிப்பிட இது உதவுகிறது." },
    "hlbt_disclaimer_note": { en: "Important: Interest savings, rate reductions, and transfer approvals are never guaranteed. Actual pricing depends on lender underwriting, property re-valuation, and applicable foreclosure or processing charges.", ta: "முக்கியம்: வட்டி சேமிப்பு மற்றும் ஒப்புதலுக்கு உத்தரவாதம் இல்லை; இது வங்கி மதிப்பீடு மற்றும் கட்டணங்களுக்கு உட்பட்டது." },
    "hlbt_ben_h": { en: "Key Evaluation Points", ta: "முக்கிய மதிப்பீட்டு அம்சங்கள்" },
    "hlbt_b1": { en: "<strong>Potential Interest Comparison:</strong> Compare existing rate costs versus indicative refinance scenarios.", ta: "<strong>வட்டி ஒப்பீடு:</strong> தற்போதைய வட்டியுடன் புதிய வட்டி மதிப்பீட்டை ஒப்பிடலாம்." },
    "hlbt_b2": { en: "<strong>EMI Adjustment Options:</strong> Assess monthly cashflow impact across modified rates.", ta: "<strong>EMI சரிசெய்தல்:</strong> மாதாந்திர திருப்பிச் செலுத்தும் சுமையை மதிப்பிடலாம்." },
    "hlbt_b3": { en: "<strong>Revised Repayment Tenure:</strong> Explore extending or shortening remaining tenure within lender age caps.", ta: "<strong>திருத்தப்பட்ட தவணைக்காலம்:</strong> மீதமுள்ள தவணைக்காலத்தை மாற்றியமைக்க வாய்ப்பு." },
    "hlbt_b4": { en: "<strong>Break-Even Awareness:</strong> Weigh processing, legal, and valuation fees before deciding.", ta: "<strong>Break-Even கணக்கீடு:</strong> பரிமாற்றக் கட்டணங்களை முன்கூட்டியே கணக்கிட்டுப் பார்க்கலாம்." },
    "bt_calc_h": { en: "Home Loan Balance Transfer Calculator", ta: "வீட்டுக் கடன் பேலன்ஸ் டிரான்ஸ்ஃபர் கணிப்பான்" },
    "hlbt_elig_h": { en: "Typical Eligibility &amp; Process", ta: "தகுதி &amp; நடைமுறை" },
    "hlbt_e1": { en: "Consistent repayment history on your current home loan (generally 12+ EMIs paid)", ta: "தற்போதைய வீட்டுக் கடனில் முறையான திருப்பிச் செலுத்தல் பதிவு" },
    "hlbt_e2": { en: "Clear legal chain of property documents held by existing lender", ta: "சொத்து ஆவணங்களின் தெளிவான சட்டத் தொடர்ச்சி" },
    "hlbt_e3": { en: "Credit score and income stability meeting target lender policy", ta: "இலக்கு வங்கியின் கொள்கைக்கு ஏற்ற சிபில் ஸ்கோர் மற்றும் வருமானம்" },
    "hlbt_docs_h": { en: "Key Documents Required", ta: "தேவையான முக்கிய ஆவணங்கள்" },
    "hlbt_d1": { en: "Existing Loan Sanction Letter &amp; Repayment Track Statement (12 months)", ta: "தற்போதைய கடன் அனுமதி கடிதம் &amp; 12 மாத திருப்பிச் செலுத்தும் அறிக்கை" },
    "hlbt_d2": { en: "Outstanding Principal / Foreclosure Letter &amp; LOD (List of Documents)", ta: "நிலுவைத் தொகை அறிக்கை &amp; ஆவணப் பட்டியல் (LOD)" },
    "hlbt_d3": { en: "Applicant KYC (PAN, Aadhaar) &amp; latest Salary / Business Income proofs", ta: "KYC (பான், ஆதார்) &amp; வருமான சான்றுகள்" },
    "hlbt_d4": { en: "Copies of registered Property Title Deeds &amp; Tax receipts", ta: "பதிவு செய்யப்பட்ட சொத்து பத்திர நகல்கள்" },
    "hlbt_proc_h": { en: "Home Loan Balance Transfer Enquiry", ta: "வீட்டுக் கடன் பேலன்ஸ் டிரான்ஸ்ஃபர் விசாரணை" },

    // LAP Balance Transfer Page
    "lapbt_eyebrow": { en: "Balance Transfer &bull; Mortgage Refinance", ta: "பேலன்ஸ் டிரான்ஸ்ஃபர் &bull; சொத்துக் கடன்" },
    "lapbt_title": { en: "LAP Balance Transfer", ta: "LAP பேலன்ஸ் டிரான்ஸ்ஃபர்" },
    "lapbt_copy": { en: "Enquire about transferring your existing Loan Against Property to review potential EMI changes, interest cost differences, and revised repayment terms.", ta: "உங்கள் தற்போதைய சொத்து மீதான கடனை (LAP) மறுநிதியளிப்பு செய்வதற்கான வாய்ப்புகளை அறியுங்கள்." },
    "lapbt_p1": { en: "Residential &amp; Commercial Collateral", ta: "குடியிருப்பு &amp; வணிக சொத்துக்கள்" },
    "lapbt_p2": { en: "Subject to Valuation &amp; Eligibility", ta: "சொத்து மதிப்பீடு &amp; தகுதிக்கு உட்பட்டது" },
    "lapbt_what_h": { en: "Understanding LAP Balance Transfer", ta: "LAP பேலன்ஸ் டிரான்ஸ்ஃபர் விளக்கம்" },
    "lapbt_what_p1": { en: "LAP Balance Transfer allows borrowers servicing an existing Loan Against Property to explore shifting their remaining principal balance to a new bank or NBFC based on fresh property valuation and repayment assessment.", ta: "ஏற்கனவே உள்ள சொத்துக் கடனை புதிய சொத்து மதிப்பீடு மற்றும் தகுதி அடிப்படையில் வேறொரு வங்கிக்கு மாற்றுவதாகும்." },
    "lapbt_what_p2": { en: "Borrowers compare existing interest terms, monthly EMI burden, and remaining tenure while retaining ownership of their residential or commercial premises.", ta: "உரிமையை தக்கவைத்துக்கொண்டே வட்டி மற்றும் EMI சுமையை ஒப்பிடலாம்." },
    "lapbt_disclaimer_note": { en: "Important: Property-backed loans involve mortgage risk upon default. Balance transfer savings, revised tenures, or top-up eligibility are subject exclusively to lender policy and valuation—never guaranteed.", ta: "முக்கியம்: அடமான நிபந்தனைகள் மற்றும் கடன் சேமிப்பு வங்கி மதிப்பீட்டைச் சார்ந்தது; உத்தரவாதம் இல்லை." },
    "lapbt_ben_h": { en: "What Borrowers Compare", ta: "ஒப்பிடப்படும் முக்கிய அம்சங்கள்" },
    "lapbt_b1": { en: "<strong>EMI Comparison:</strong> Review how a hypothetical lower rate changes monthly cash outflow.", ta: "<strong>EMI ஒப்பீடு:</strong> மாதாந்திர தவணை எவ்வாறு மாறுகிறது என்பதை மதிப்பிடலாம்." },
    "lapbt_b2": { en: "<strong>Interest Cost Estimation:</strong> Evaluate remaining interest before and after transfer fees.", ta: "<strong>வட்டி மதிப்பீடு:</strong> கட்டணங்களுக்குப் பிறகான வட்டி வேறுபாட்டைக் கணக்கிடலாம்." },
    "lapbt_b3": { en: "<strong>Revised Repayment Options:</strong> Align tenure with business or household cash flows.", ta: "<strong>திருத்தப்பட்ட தவணை:</strong> வணிக வருமானத்திற்கு ஏற்ப தவணையை மாற்றியமைக்கலாம்." },
    "lapbt_b4": { en: "<strong>Fresh Property Assessment:</strong> Target lender evaluates current market value and legal title.", ta: "<strong>புதிய சொத்து மதிப்பீடு:</strong> தற்போதைய சந்தை மதிப்பு மற்றும் சட்டத் தகுதி சரிபார்க்கப்படும்." },
    "lapbt_what_h2": { en: "LAP Balance Transfer Comparison Calculator", ta: "LAP பேலன்ஸ் டிரான்ஸ்ஃபர் கணிப்பான்" },

    // Commercial Property Purchase Page
    "cpp_eyebrow": { en: "Commercial Finance &bull; Property Acquisition", ta: "வணிக நிதி &bull; சொத்து கொள்முதல்" },
    "cpp_title": { en: "Commercial Property Purchase", ta: "வணிக சொத்து கொள்முதல் கடன்" },
    "cpp_copy": { en: "Looking to purchase a commercial property? BKL Association can help you explore suitable financing options based on property value, applicant eligibility and lender requirements. Contact us for details.", ta: "வணிக சொத்து வாங்க விரும்புகிறீர்களா? சொத்து மதிப்பு, விண்ணப்பதாரர் தகுதி மற்றும் வங்கி விதிமுறைகளுக்கு ஏற்ப நிதி விருப்பங்களை அறிய பிகேஎல் அசோசியேஷன் உதவுகிறது." },
    "cpp_p1": { en: "Shops &bull; Offices &bull; Commercial Units", ta: "கடைகள் &bull; அலுவலகங்கள் &bull; வணிக வளாகங்கள்" },
    "cpp_p2": { en: "Loan Amount Based on Valuation &amp; Eligibility", ta: "மதிப்பீடு &amp; தகுதிக்கு ஏற்ப கடன் தொகை" },
    "cpp_intro_h": { en: "Financing Your Business Premises", ta: "வணிக சொத்து கொள்முதலுக்கான நிதி வழிகாட்டுதல்" },
    "cpp_intro_p1": { en: "Acquiring a dedicated retail storefront, office floor, or commercial unit builds long-term business stability. BKL Association assists professionals, traders, and enterprises across Tamil Nadu in structuring commercial property purchase enquiries.", ta: "வணிக கடை, அலுவலகம் அல்லது வணிக கட்டிடம் வாங்குவது நீண்டகால வணிக வளர்ச்சிக்கு உதவுகிறது." },
    "cpp_intro_p2": { en: "<strong>Important Policy Note:</strong> There is no pre-fixed minimum or maximum loan cap advertised for Commercial Property Purchase. Loan amount is subject to property valuation and lender eligibility.", ta: "<strong>முக்கிய குறிப்பு:</strong> நிலையான குறைந்தபட்ச/அதிகபட்ச வரம்பு நிர்ணயிக்கப்படவில்லை; கடன் தொகை சொத்து மதிப்பு மற்றும் தகுதிக்கு உட்பட்டது." },
    "cpp_types_h": { en: "Eligible Commercial Property Types", ta: "தகுதியான வணிக சொத்து வகைகள்" },
    "cpp_t1": { en: "Commercial Shops &amp; Retail Outlets", ta: "வணிக கடைகள் &amp; சில்லறை விற்பனை இடங்கள்" },
    "cpp_t2": { en: "Office Spaces &amp; Professional Chambers", ta: "அலுவலக இடங்கள் &amp; தொழில்முறை அறைகள்" },
    "cpp_t3": { en: "Independent Business Buildings", ta: "தனி வணிக கட்டிடங்கள்" },
    "cpp_t4": { en: "Approved Commercial Units", ta: "அங்கீகரிக்கப்பட்ட வணிக அலகுகள்" },

    // Commercial Mortgage Page
    "cm_eyebrow": { en: "Commercial Finance &bull; Property Equity", ta: "வணிக நிதி &bull; சொத்து அடமானம்" },
    "cm_title": { en: "Commercial Mortgage", ta: "வணிக அடமானக் கடன்" },
    "cm_copy": { en: "Unlock the financial potential of your commercial property. Explore mortgage financing options with BKL Association, subject to property valuation and lender eligibility.", ta: "உங்கள் வணிக சொத்தின் நிதி திறனைப் பயன்படுத்துங்கள். சொத்து மதிப்பீடு மற்றும் வங்கி தகுதிக்கு உட்பட்ட அடமான நிதி விருப்பங்களை பிகேஎல் அசோசியேஷனுடன் ஆராயுங்கள்." },
    "cm_p1": { en: "Backed by Owned Commercial Premises", ta: "சொந்த வணிக சொத்தின் அடிப்படையில்" },
    "cm_p2": { en: "Subject to Valuation &amp; Lender Policy", ta: "மதிப்பீடு &amp; வங்கி கொள்கைக்கு உட்பட்டது" },
    "cm_intro_h": { en: "Property-Backed Commercial Liquidity", ta: "வணிக சொத்து அடமான நிதி உதவி" },
    "cm_intro_p1": { en: "Businesses holding clear-title commercial real estate can explore mortgage financing to fund working capital, equipment expansion, facility upgrades, or debt restructuring.", ta: "தெளிவான உரிமை கொண்ட வணிக சொத்துக்கள் மூலம் தொழில் விரிவாக்கம் அல்லது பணி மூலதன நிதி பெறலாம்." },
    "cm_intro_p2": { en: "<strong>Important Policy Note:</strong> No fixed minimum or maximum loan limit is published for Commercial Mortgage. Loan amount is subject to property valuation, lender policy and applicant eligibility.", ta: "<strong>முக்கிய குறிப்பு:</strong> நிலையான வரம்பு எதுவும் வெளியிடப்படவில்லை; கடன் தொகை சொத்து மதிப்பீடு மற்றும் வங்கி கொள்கையைச் சார்ந்தது." },
    "cm_types_h": { en: "Eligible Commercial Properties", ta: "தகுதியான வணிக சொத்துக்கள்" },
    "cm_t1": { en: "Owned Commercial Shops &amp; Showrooms", ta: "சொந்த வணிக கடைகள் &amp; காட்சியகங்கள்" },
    "cm_t2": { en: "Office Buildings &amp; Commercial Floors", ta: "அலுவலக கட்டிடங்கள் &amp; வணிக தளங்கள்" },
    "cm_t3": { en: "Self-Occupied or Leased Business Premises", ta: "வணிகப் பயன்பாட்டில் உள்ள கட்டிடங்கள்" },
    "cm_t4": { en: "Clear-Title Commercial Units Across Tamil Nadu", ta: "தமிழ்நாடு முழுவதும் உள்ள தெளிவான வணிக சொத்துக்கள்" }
  };

  function setLanguage(lang) {
    if (lang !== "en" && lang !== "ta") lang = "en";
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        localStorage.setItem("bkl_lang", lang);
      }
    } catch (e) {}

    document.documentElement.lang = lang;
    if (document.body) {
      document.body.classList.toggle("lang-ta", lang === "ta");
    }

    // Update buttons state
    document.querySelectorAll("[data-lang-btn]").forEach(function (btn) {
      var isTarget = btn.getAttribute("data-lang-btn") === lang;
      btn.classList.toggle("is-active", isTarget);
      btn.setAttribute("aria-pressed", isTarget ? "true" : "false");
    });

    // Update all i18n nodes
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      if (translations[key] && translations[key][lang]) {
        var svg = el.querySelector("svg");
        if (svg) {
          var svgCopy = svg.outerHTML;
          el.innerHTML = svgCopy + " " + translations[key][lang];
        } else {
          el.innerHTML = translations[key][lang];
        }
      }
    });
  }

  // Expose globally
  window.setLanguage = setLanguage;

  // Event delegation for clicks
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-lang-btn]");
    if (btn) {
      e.preventDefault();
      var targetLang = btn.getAttribute("data-lang-btn");
      setLanguage(targetLang);
    }
  });

  // Init language from URL param, storage, or default en
  var savedLang = "en";
  try {
    if (typeof window !== "undefined") {
      var urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get("lang")) {
        savedLang = urlParams.get("lang");
      } else if (window.localStorage) {
        savedLang = localStorage.getItem("bkl_lang") || "en";
      }
    }
  } catch (e) {}
  setLanguage(savedLang);

})();
