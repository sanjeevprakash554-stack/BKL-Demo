/**
 * BKL Association — Phase 8 Admin Dashboard Controller
 * Connects strictly to protected Flask Admin APIs (/api/admin/*) with session management.
 */
(function () {
  "use strict";

  var TOKEN_KEY = "bkl_admin_token";
  var USER_KEY = "bkl_admin_user";
  var PAGE_LIMIT = 25;

  function getApiBase() {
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

  var API_BASE = getApiBase();

  var STATUS_LIST = ["New", "Contacted", "Follow-up", "In Progress", "Converted", "Closed"];
  var PRODUCT_LIST = [
    "Home Loan",
    "Loan Against Property",
    "Personal Loan",
    "Home Loan Balance Transfer",
    "LAP Balance Transfer",
    "Commercial Property Purchase",
    "Commercial Mortgage",
    "General Contact"
  ];

  // DOM References
  var loginView = document.getElementById("admin-login-view");
  var dashboardView = document.getElementById("admin-dashboard-view");
  var loginForm = document.getElementById("admin-login-form");
  var loginError = document.getElementById("admin-login-error");
  var togglePwdBtn = document.getElementById("toggle-admin-pwd");
  var userDisplay = document.getElementById("admin-user-display");

  var logoutBtn = document.getElementById("admin-logout-btn");
  var refreshBtn = document.getElementById("admin-refresh-btn");
  var exportBtn = document.getElementById("admin-export-btn");
  var resetFiltersBtn = document.getElementById("admin-reset-filters");

  var searchInput = document.getElementById("filter-search");
  var productSelect = document.getElementById("filter-product");
  var statusSelect = document.getElementById("filter-status");
  var tableBody = document.getElementById("admin-enquiries-body");
  var paginationInfo = document.getElementById("admin-pagination-info");
  var prevPageBtn = document.getElementById("admin-prev-page");
  var nextPageBtn = document.getElementById("admin-next-page");
  var dashNotice = document.getElementById("admin-dash-notice");

  var modalBackdrop = document.getElementById("admin-detail-modal");
  var modalCloseBtn = document.getElementById("admin-modal-close");
  var modalRefTitle = document.getElementById("modal-ref-title");
  var modalStatusPill = document.getElementById("modal-status-pill");
  var modalDetailContent = document.getElementById("modal-detail-content");
  var modalStatusSelect = document.getElementById("modal-status-select");
  var modalAdminNotes = document.getElementById("modal-admin-notes");
  var modalStatusForm = document.getElementById("modal-status-form");
  var modalFeedback = document.getElementById("modal-status-feedback");

  var state = {
    items: [],
    total: 0,
    offset: 0,
    activeRefId: null,
    searchTimer: null
  };

  function getToken() {
    try {
      return sessionStorage.getItem(TOKEN_KEY) || "";
    } catch (e) {
      return "";
    }
  }

  function setSession(token, username) {
    try {
      sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(USER_KEY, username || "Admin");
    } catch (e) {}
  }

  function clearSession() {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
    } catch (e) {}
    state.items = [];
    state.total = 0;
    state.offset = 0;
    state.activeRefId = null;
    if (tableBody) tableBody.innerHTML = "";
    if (modalDetailContent) modalDetailContent.innerHTML = "";
    closeModal();
  }

  function showAlert(el, msg, variant) {
    if (!el) return;
    el.textContent = msg;
    el.className = "admin-alert is-" + (variant || "error");
    el.hidden = false;
  }

  function hideAlert(el) {
    if (!el) return;
    el.hidden = true;
    el.textContent = "";
  }

  function formatINR(val) {
    if (val === null || val === undefined || val === "") return "—";
    var num = Number(String(val).replace(/,/g, "").replace(/[₹\s]/g, ""));
    if (!Number.isFinite(num) || num <= 0) return String(val);
    try {
      return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
      }).format(num);
    } catch (e) {
      return "₹ " + num.toLocaleString("en-IN");
    }
  }

  function formatDate(isoStr) {
    if (!isoStr) return "—";
    try {
      var d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      return d.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (e) {
      return isoStr;
    }
  }

  function statusClass(status) {
    return "status-" + String(status || "New").toLowerCase().replace(/\s+/g, "-");
  }

  function switchToLogin(expiredMsg) {
    clearSession();
    if (dashboardView) dashboardView.hidden = true;
    if (loginView) loginView.hidden = false;
    if (expiredMsg) showAlert(loginError, expiredMsg, "error");
  }

  function switchToDashboard(username) {
    hideAlert(loginError);
    if (loginView) loginView.hidden = true;
    if (dashboardView) dashboardView.hidden = false;
    if (userDisplay) userDisplay.textContent = "Signed in: " + (username || "Admin");
  }

  function authHeaders(extra) {
    var h = Object.assign({ Authorization: "Bearer " + getToken() }, extra || {});
    return h;
  }

  function handleUnauthorized(res) {
    if (res.status === 401) {
      switchToLogin("Your admin session has expired or is invalid. Please sign in again.");
      return true;
    }
    return false;
  }

  function populateFilterSelects() {
    if (productSelect && productSelect.options.length <= 1) {
      PRODUCT_LIST.forEach(function (prod) {
        var opt = document.createElement("option");
        opt.value = prod;
        opt.textContent = prod;
        productSelect.appendChild(opt);
      });
    }
    if (statusSelect && statusSelect.options.length <= 1) {
      STATUS_LIST.forEach(function (st) {
        var opt = document.createElement("option");
        opt.value = st;
        opt.textContent = st;
        statusSelect.appendChild(opt);
      });
    }
    if (modalStatusSelect && modalStatusSelect.options.length === 0) {
      STATUS_LIST.forEach(function (st) {
        var opt = document.createElement("option");
        opt.value = st;
        opt.textContent = st;
        modalStatusSelect.appendChild(opt);
      });
    }
  }

  function updateStatCards(stats) {
    var totalEl = document.querySelector('[data-stat="total"]');
    if (totalEl) totalEl.textContent = String((stats && stats.total) || 0);

    var byStatus = (stats && stats.by_status) || {};
    STATUS_LIST.forEach(function (st) {
      var el = document.querySelector('[data-stat="' + st + '"]');
      if (el) el.textContent = String(byStatus[st] || 0);
    });

    // Highlight active status card
    var currentStatus = statusSelect ? statusSelect.value : "";
    document.querySelectorAll(".admin-stat-card").forEach(function (card) {
      var target = card.getAttribute("data-stat-filter");
      card.classList.toggle("is-selected", target === currentStatus);
    });
  }

  function createRowCell(label, childOrText) {
    var td = document.createElement("td");
    td.setAttribute("data-label", label);
    if (typeof childOrText === "string") td.textContent = childOrText;
    else if (childOrText) td.appendChild(childOrText);
    return td;
  }

  function renderTable(items) {
    if (!tableBody) return;
    tableBody.innerHTML = "";

    if (!items || items.length === 0) {
      var emptyRow = document.createElement("tr");
      var emptyCell = document.createElement("td");
      emptyCell.colSpan = 8;
      emptyCell.className = "admin-empty";
      emptyCell.textContent = "No matching enquiries found for the selected filters.";
      emptyRow.appendChild(emptyCell);
      tableBody.appendChild(emptyRow);
      return;
    }

    items.forEach(function (item) {
      var tr = document.createElement("tr");
      tr.setAttribute("data-ref-row", item.reference_id);

      // 1. Reference ID
      var refSpan = document.createElement("span");
      refSpan.className = "admin-ref-code";
      refSpan.textContent = item.reference_id;
      tr.appendChild(createRowCell("Reference ID", refSpan));

      // 2. Applicant Name
      var nameWrap = document.createElement("div");
      var nameStrong = document.createElement("strong");
      nameStrong.textContent = item.applicant_name || "—";
      nameWrap.appendChild(nameStrong);
      if (item.city) {
        var citySmall = document.createElement("div");
        citySmall.className = "muted";
        citySmall.style.fontSize = "0.76rem";
        citySmall.textContent = item.city;
        nameWrap.appendChild(citySmall);
      }
      tr.appendChild(createRowCell("Applicant Name", nameWrap));

      // 3. Mobile Number
      var telLink = document.createElement("a");
      telLink.href = "tel:" + (item.mobile || "");
      telLink.textContent = item.mobile || "—";
      telLink.style.fontWeight = "600";
      telLink.style.color = "var(--primary-navy)";
      telLink.addEventListener("click", function (ev) { ev.stopPropagation(); });
      tr.appendChild(createRowCell("Mobile Number", telLink));

      // 4. Loan Product
      tr.appendChild(createRowCell("Loan Product", item.loan_product || "—"));

      // 5. Requested Amount
      tr.appendChild(createRowCell("Requested Amount", formatINR(item.loan_amount)));

      // 6. Submission Date
      tr.appendChild(createRowCell("Submission Date", formatDate(item.created_at)));

      // 7. Enquiry Status
      var badge = document.createElement("span");
      badge.className = "status-pill " + statusClass(item.status);
      badge.textContent = item.status || "New";
      tr.appendChild(createRowCell("Status", badge));

      // 8. Actions
      var actWrap = document.createElement("div");
      actWrap.className = "admin-row-actions";

      var viewBtn = document.createElement("button");
      viewBtn.type = "button";
      viewBtn.className = "admin-icon-link";
      viewBtn.textContent = "Details";
      viewBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        openDetailModal(item);
      });
      actWrap.appendChild(viewBtn);

      if (item.mobile) {
        var waLink = document.createElement("a");
        waLink.className = "admin-icon-link wa";
        waLink.href = buildWhatsAppUrl(item);
        waLink.target = "_blank";
        waLink.rel = "noopener noreferrer";
        waLink.textContent = "WhatsApp";
        waLink.addEventListener("click", function (ev) { ev.stopPropagation(); });
        actWrap.appendChild(waLink);
      }

      tr.appendChild(createRowCell("Actions", actWrap));
      tr.addEventListener("click", function () { openDetailModal(item); });
      tableBody.appendChild(tr);
    });
  }

  function buildWhatsAppUrl(item) {
    var msg = "Hello " + (item.applicant_name || "") +
      ", this is BKL Association regarding your " + (item.loan_product || "loan") +
      " enquiry (Reference ID: " + (item.reference_id || "") + ").";
    return "https://wa.me/91" + encodeURIComponent(item.mobile || "") + "?text=" + encodeURIComponent(msg);
  }

  function addDetailSection(parent, titleText, pairs) {
    var validPairs = pairs.filter(function (p) { return p.value && p.value !== "—"; });
    if (validPairs.length === 0) return;

    var sec = document.createElement("div");
    sec.className = "admin-detail-section";

    var h3 = document.createElement("h3");
    h3.textContent = titleText;
    sec.appendChild(h3);

    var grid = document.createElement("div");
    grid.className = "admin-detail-grid";

    validPairs.forEach(function (pair) {
      var itemDiv = document.createElement("div");
      itemDiv.className = "admin-detail-item";
      var sm = document.createElement("small");
      sm.textContent = pair.label;
      var st = document.createElement("strong");
      st.textContent = pair.value;
      itemDiv.appendChild(sm);
      itemDiv.appendChild(st);
      grid.appendChild(itemDiv);
    });

    sec.appendChild(grid);
    parent.appendChild(sec);
  }

  function humanizeKey(key) {
    return String(key || "")
      .replace(/_/g, " ")
      .replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  function openDetailModal(item) {
    if (!modalBackdrop || !modalDetailContent) return;
    state.activeRefId = item.reference_id;
    hideAlert(modalFeedback);

    if (modalRefTitle) modalRefTitle.textContent = item.reference_id + " — " + (item.applicant_name || "");
    if (modalStatusPill) {
      modalStatusPill.className = "status-pill " + statusClass(item.status);
      modalStatusPill.textContent = item.status || "New";
    }

    modalDetailContent.innerHTML = "";

    // Contact Actions Bar
    var contactBar = document.createElement("div");
    contactBar.className = "admin-contact-bar";

    if (item.mobile) {
      var callA = document.createElement("a");
      callA.className = "btn btn-primary btn-sm";
      callA.href = "tel:" + item.mobile;
      callA.textContent = "Call " + item.mobile;
      contactBar.appendChild(callA);

      var waA = document.createElement("a");
      waA.className = "btn btn-whatsapp btn-sm";
      waA.href = buildWhatsAppUrl(item);
      waA.target = "_blank";
      waA.rel = "noopener noreferrer";
      waA.textContent = "WhatsApp Customer";
      contactBar.appendChild(waA);
    }

    if (item.email) {
      var mailA = document.createElement("a");
      mailA.className = "btn btn-secondary btn-sm";
      mailA.href = "mailto:" + encodeURIComponent(item.email) +
        "?subject=" + encodeURIComponent("BKL Association Enquiry - " + item.reference_id);
      mailA.textContent = "Email " + item.email;
      contactBar.appendChild(mailA);
    }
    modalDetailContent.appendChild(contactBar);

    addDetailSection(modalDetailContent, "Applicant Information", [
      { label: "Reference ID", value: item.reference_id },
      { label: "Full Name", value: item.applicant_name },
      { label: "Mobile Number", value: item.mobile },
      { label: "Email Address", value: item.email || "Not provided" },
      { label: "City / District", value: item.city || "Not specified" },
      { label: "Enquiry Source", value: item.source || "website" },
      { label: "Submitted On", value: formatDate(item.created_at) },
      { label: "Last Updated", value: formatDate(item.updated_at) }
    ]);

    addDetailSection(modalDetailContent, "Loan & Employment Details", [
      { label: "Loan Product", value: item.loan_product },
      { label: "Requested Loan Amount", value: formatINR(item.loan_amount) },
      { label: "Employment Type", value: item.employment_type || "Not specified" },
      { label: "Monthly Income", value: formatINR(item.monthly_income) },
      { label: "Existing Monthly EMI", value: formatINR(item.existing_emi) }
    ]);

    var propDetails = item.property_details || {};
    var propPairs = Object.keys(propDetails).map(function (k) {
      var v = propDetails[k];
      if (k === "property_value") v = formatINR(v);
      return { label: humanizeKey(k), value: String(v || "") };
    });
    addDetailSection(modalDetailContent, "Property Information", propPairs);

    var existingDetails = item.existing_loan_details || {};
    var existingPairs = Object.keys(existingDetails).map(function (k) {
      var v = existingDetails[k];
      if (k === "existing_bt_emi") v = formatINR(v);
      return { label: humanizeKey(k), value: String(v || "") };
    });
    addDetailSection(modalDetailContent, "Existing Lender & Work Details", existingPairs);

    if (item.additional_notes) {
      addDetailSection(modalDetailContent, "Applicant Notes", [
        { label: "Additional Notes", value: item.additional_notes }
      ]);
    }

    if (modalStatusSelect) modalStatusSelect.value = item.status || "New";
    if (modalAdminNotes) modalAdminNotes.value = item.admin_notes || "";

    modalBackdrop.classList.add("is-open");
    modalBackdrop.setAttribute("aria-hidden", "false");
    if (modalCloseBtn) modalCloseBtn.focus();
  }

  function closeModal() {
    if (!modalBackdrop) return;
    modalBackdrop.classList.remove("is-open");
    modalBackdrop.setAttribute("aria-hidden", "true");
    state.activeRefId = null;
  }

  function updatePagination(total) {
    state.total = total || 0;
    var start = state.total === 0 ? 0 : state.offset + 1;
    var end = Math.min(state.total, state.offset + state.items.length);
    if (paginationInfo) {
      paginationInfo.textContent = "Showing " + start + "–" + end + " of " + state.total + " enquiries";
    }
    if (prevPageBtn) prevPageBtn.disabled = state.offset <= 0;
    if (nextPageBtn) nextPageBtn.disabled = state.offset + PAGE_LIMIT >= state.total;
  }

  function buildFilterQuery(includePaging) {
    var params = new URLSearchParams();
    var st = statusSelect ? statusSelect.value.trim() : "";
    var pr = productSelect ? productSelect.value.trim() : "";
    var q = searchInput ? searchInput.value.trim() : "";
    if (st) params.set("status", st);
    if (pr) params.set("product", pr);
    if (q) params.set("q", q);
    if (includePaging) {
      params.set("limit", String(PAGE_LIMIT));
      params.set("offset", String(state.offset));
    }
    return params.toString();
  }

  function fetchEnquiries() {
    hideAlert(dashNotice);
    var query = buildFilterQuery(true);
    return fetch(API_BASE + "/api/admin/enquiries?" + query, {
      method: "GET",
      headers: authHeaders()
    })
      .then(function (res) {
        if (handleUnauthorized(res)) return null;
        return res.json().then(function (data) {
          return { ok: res.ok, data: data };
        });
      })
      .then(function (result) {
        if (!result) return;
        if (!result.ok) {
          throw new Error((result.data && result.data.error) || "Failed to load enquiries.");
        }
        state.items = result.data.items || [];
        renderTable(state.items);
        updateStatCards(result.data.stats || {});
        updatePagination(result.data.total || 0);
      })
      .catch(function (err) {
        showAlert(dashNotice, err.message || "Unable to connect to the backend API.", "error");
      });
  }

  // Event Listeners
  if (togglePwdBtn) {
    togglePwdBtn.addEventListener("click", function () {
      var pwdInput = document.getElementById("admin-password");
      if (!pwdInput) return;
      var show = pwdInput.type === "password";
      pwdInput.type = show ? "text" : "password";
      togglePwdBtn.textContent = show ? "Hide" : "Show";
    });
  }

  if (loginForm) {
    loginForm.addEventListener("submit", function (event) {
      event.preventDefault();
      hideAlert(loginError);
      var username = (document.getElementById("admin-username").value || "").trim();
      var password = document.getElementById("admin-password").value || "";
      if (!username || !password) {
        showAlert(loginError, "Please enter both username and password.", "error");
        return;
      }

      var btn = loginForm.querySelector('[type="submit"]');
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Signing in...";
      }

      fetch(API_BASE + "/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username, password: password })
      })
        .then(function (res) {
          return res.json().then(function (data) {
            return { ok: res.ok, data: data };
          });
        })
        .then(function (result) {
          if (!result.ok || !result.data || !result.data.token) {
            throw new Error((result.data && result.data.error) || "Invalid administrator credentials.");
          }
          setSession(result.data.token, result.data.username || username);
          loginForm.reset();
          switchToDashboard(result.data.username || username);
          populateFilterSelects();
          fetchEnquiries();
        })
        .catch(function (err) {
          showAlert(loginError, err.message || "Authentication failed.", "error");
        })
        .finally(function () {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Sign In to Dashboard";
          }
        });
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", function () {
      var tok = getToken();
      if (tok) {
        fetch(API_BASE + "/api/admin/logout", {
          method: "POST",
          headers: authHeaders()
        }).catch(function () {});
      }
      switchToLogin("");
      showAlert(loginError, "You have been signed out securely.", "info");
    });
  }

  if (refreshBtn) {
    refreshBtn.addEventListener("click", function () {
      fetchEnquiries();
    });
  }

  if (exportBtn) {
    exportBtn.addEventListener("click", function () {
      hideAlert(dashNotice);
      var query = buildFilterQuery(false);
      fetch(API_BASE + "/api/admin/enquiries/export.csv?" + query, {
        method: "GET",
        headers: authHeaders()
      })
        .then(function (res) {
          if (handleUnauthorized(res)) return null;
          if (!res.ok) throw new Error("Failed to export CSV.");
          return res.blob();
        })
        .then(function (blob) {
          if (!blob) return;
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = "bkl_enquiries_export.csv";
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        })
        .catch(function (err) {
          showAlert(dashNotice, err.message || "CSV export failed.", "error");
        });
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", function () {
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(function () {
        state.offset = 0;
        fetchEnquiries();
      }, 250);
    });
  }

  if (productSelect) {
    productSelect.addEventListener("change", function () {
      state.offset = 0;
      fetchEnquiries();
    });
  }

  if (statusSelect) {
    statusSelect.addEventListener("change", function () {
      state.offset = 0;
      fetchEnquiries();
    });
  }

  if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener("click", function () {
      if (searchInput) searchInput.value = "";
      if (productSelect) productSelect.value = "";
      if (statusSelect) statusSelect.value = "";
      state.offset = 0;
      fetchEnquiries();
    });
  }

  document.querySelectorAll(".admin-stat-card").forEach(function (card) {
    card.addEventListener("click", function () {
      if (!statusSelect) return;
      var target = card.getAttribute("data-stat-filter") || "";
      statusSelect.value = statusSelect.value === target ? "" : target;
      state.offset = 0;
      fetchEnquiries();
    });
  });

  if (prevPageBtn) {
    prevPageBtn.addEventListener("click", function () {
      state.offset = Math.max(0, state.offset - PAGE_LIMIT);
      fetchEnquiries();
    });
  }

  if (nextPageBtn) {
    nextPageBtn.addEventListener("click", function () {
      if (state.offset + PAGE_LIMIT < state.total) {
        state.offset += PAGE_LIMIT;
        fetchEnquiries();
      }
    });
  }

  if (modalCloseBtn) modalCloseBtn.addEventListener("click", closeModal);
  if (modalBackdrop) {
    modalBackdrop.addEventListener("click", function (ev) {
      if (ev.target === modalBackdrop) closeModal();
    });
  }
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && modalBackdrop && modalBackdrop.classList.contains("is-open")) {
      closeModal();
    }
  });

  if (modalStatusForm) {
    modalStatusForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (!state.activeRefId) return;
      hideAlert(modalFeedback);

      var newStatus = modalStatusSelect ? modalStatusSelect.value : "";
      var adminNotes = modalAdminNotes ? modalAdminNotes.value.trim() : "";

      var saveBtn = modalStatusForm.querySelector('[type="submit"]');
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = "Saving...";
      }

      fetch(API_BASE + "/api/admin/enquiries/" + encodeURIComponent(state.activeRefId) + "/status", {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ status: newStatus, admin_notes: adminNotes })
      })
        .then(function (res) {
          if (handleUnauthorized(res)) return null;
          return res.json().then(function (data) {
            return { ok: res.ok, data: data };
          });
        })
        .then(function (result) {
          if (!result) return;
          if (!result.ok || !result.data || !result.data.enquiry) {
            throw new Error((result.data && result.data.error) || "Could not update status.");
          }
          var updated = result.data.enquiry;
          if (modalStatusPill) {
            modalStatusPill.className = "status-pill " + statusClass(updated.status);
            modalStatusPill.textContent = updated.status;
          }
          showAlert(modalFeedback, "Status updated to " + updated.status + ".", "success");
          fetchEnquiries();
        })
        .catch(function (err) {
          showAlert(modalFeedback, err.message || "Update failed.", "error");
        })
        .finally(function () {
          if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = "Save Status Update";
          }
        });
    });
  }

  // Initial Session Verification on Load
  (function initAdmin() {
    populateFilterSelects();
    var token = getToken();
    if (!token) {
      switchToLogin("");
      return;
    }

    fetch(API_BASE + "/api/admin/session", {
      method: "GET",
      headers: authHeaders()
    })
      .then(function (res) {
        if (!res.ok) throw new Error("Session expired or invalid.");
        return res.json();
      })
      .then(function (data) {
        switchToDashboard(data.username || sessionStorage.getItem(USER_KEY) || "Admin");
        fetchEnquiries();
      })
      .catch(function () {
        switchToLogin("Your previous session has expired. Please sign in again.");
      });
  })();
})();

