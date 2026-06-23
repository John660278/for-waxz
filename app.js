const STORAGE_KEY = "personal-ledger-v1";
const DEFAULT_CATEGORIES = ["ใช้หนี้", "ของกิน", "ค่าจำเป็น", "ของใช้", "รายเดือน", "ให้คนยืม", "ทำฟัน"];

const dom = {};
let state = loadState();
let expenseChart;
let calendarCursor = new Date();
let selectedCalendarDate = toDateInputValue(new Date());

document.addEventListener("DOMContentLoaded", () => {
  bindDom();
  bindEvents();
  populateCategories();
  render();
  if (state.startAmount === null) {
    openModal(dom.startDialog);
  }
});

function bindDom() {
  [
    "settingsToggle",
    "settingsMenu",
    "incomeForm",
    "incomeAmount",
    "incomeDate",
    "expenseForm",
    "expenseAmount",
    "expenseCategory",
    "expenseDate",
    "expenseDetail",
    "addCategoryBtn",
    "categoryDialog",
    "categoryForm",
    "newCategoryInput",
    "startDialog",
    "startForm",
    "startAmountInput",
    "editDialog",
    "editForm",
    "editId",
    "editType",
    "editAmount",
    "editDate",
    "editCategory",
    "editCategoryWrap",
    "editDetail",
    "editDetailWrap",
    "downloadPdfBtn",
    "openHistoryBtn",
    "historyDialog",
    "reportHistoryList",
    "reportPreviewDialog",
    "reportPreviewTitle",
    "reportPreviewMeta",
    "reportPreviewSummary",
    "reportPreviewCategories",
    "reportPreviewTransactions",
    "exportBtn",
    "importInput",
    "resetBtn",
    "confirmResetDialog",
    "confirmResetForm",
    "searchInput",
    "sortSelect",
    "startAmountCard",
    "incomeCard",
    "expenseCard",
    "balanceCard",
    "categorySummaryBody",
    "transactionBody",
    "calendarGrid",
    "calendarMonthLabel",
    "prevMonthBtn",
    "nextMonthBtn",
    "selectedDayTitle",
    "selectedDaySummary",
    "selectedDayList",
    "expenseChart",
    "emptyChart",
    "toast"
  ].forEach((id) => {
    dom[id] = document.getElementById(id);
  });
}

function bindEvents() {
  document.querySelectorAll(".nav-btn").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });

  dom.settingsToggle.addEventListener("click", () => {
    const isOpen = dom.settingsMenu.classList.toggle("open");
    dom.settingsToggle.setAttribute("aria-expanded", String(isOpen));
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".settings")) {
      closeSettings();
    }
  });

  dom.startForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const amount = parseAmount(dom.startAmountInput.value);
    if (amount === null || amount < 0) return showToast("กรุณากรอกเงินตั้งต้นให้ถูกต้อง");
    state.startAmount = amount;
    saveState();
    dom.startDialog.close();
    render();
  });

  dom.incomeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    ensureStarted(() => {
      const amount = parseAmount(dom.incomeAmount.value);
      if (!amount) return showToast("กรุณากรอกจำนวนเงินรายรับ");
      addTransaction({ type: "income", amount, category: "", detail: "", createdAt: resolveEntryDate(dom.incomeDate.value) });
      clearIncomeForm();
      showToast("บันทึกรายรับแล้ว");
    });
  });

  dom.expenseForm.addEventListener("submit", (event) => {
    event.preventDefault();
    ensureStarted(() => {
      const amount = parseAmount(dom.expenseAmount.value);
      if (!amount) return showToast("กรุณากรอกจำนวนเงินรายจ่าย");
      addTransaction({
        type: "expense",
        amount,
        category: dom.expenseCategory.value,
        detail: dom.expenseDetail.value.trim(),
        createdAt: resolveEntryDate(dom.expenseDate.value)
      });
      clearExpenseForm();
      showToast("บันทึกรายจ่ายแล้ว");
    });
  });

  dom.addCategoryBtn.addEventListener("click", () => openModal(dom.categoryDialog));
  dom.categoryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const category = dom.newCategoryInput.value.trim();
    if (!category) return showToast("กรุณากรอกชื่อหมวดหมู่");
    if (state.categories.includes(category)) return showToast("มีหมวดหมู่นี้อยู่แล้ว");
    state.categories.push(category);
    saveState();
    populateCategories();
    dom.expenseCategory.value = category;
    dom.categoryForm.reset();
    dom.categoryDialog.close();
    showToast("เพิ่มหมวดหมู่แล้ว");
  });

  dom.editType.addEventListener("change", syncEditFields);
  dom.editForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const id = dom.editId.value;
    const transaction = state.transactions.find((item) => item.id === id);
    const amount = parseAmount(dom.editAmount.value);
    if (!transaction || !amount) return showToast("กรุณากรอกข้อมูลให้ถูกต้อง");
    transaction.type = dom.editType.value;
    transaction.amount = amount;
    transaction.createdAt = resolveEntryDate(dom.editDate.value, transaction.createdAt);
    transaction.category = transaction.type === "expense" ? dom.editCategory.value : "";
    transaction.detail = transaction.type === "expense" ? dom.editDetail.value.trim() : "";
    selectedCalendarDate = toDateInputValue(transaction.createdAt);
    const editedDate = new Date(transaction.createdAt);
    if (!Number.isNaN(editedDate.getTime())) {
      calendarCursor = new Date(editedDate.getFullYear(), editedDate.getMonth(), 1);
    }
    saveState();
    dom.editDialog.close();
    render();
    showToast("แก้ไขรายการแล้ว");
  });

  document.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => document.getElementById(button.dataset.close).close());
  });

  dom.searchInput.addEventListener("input", renderTransactions);
  dom.sortSelect.addEventListener("change", renderTransactions);
  dom.prevMonthBtn.addEventListener("click", () => moveCalendarMonth(-1));
  dom.nextMonthBtn.addEventListener("click", () => moveCalendarMonth(1));
  dom.downloadPdfBtn.addEventListener("click", () => createAndDownloadCurrentReport());
  dom.openHistoryBtn.addEventListener("click", () => {
    renderReportHistory();
    openModal(dom.historyDialog);
    closeSettings();
  });
  dom.exportBtn.addEventListener("click", exportData);
  dom.importInput.addEventListener("change", importData);
  dom.resetBtn.addEventListener("click", requestReset);
  dom.confirmResetForm.addEventListener("submit", (event) => {
    event.preventDefault();
    state.startAmount = null;
    state.transactions = [];
    saveState();
    dom.confirmResetDialog.close();
    render();
    openModal(dom.startDialog);
    showToast("เริ่มรอบใหม่แล้ว");
  });
}

function loadState() {
  const fallback = {
    startAmount: null,
    categories: [...DEFAULT_CATEGORIES],
    transactions: [],
    reports: []
  };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== "object") return fallback;
    return {
      startAmount: typeof saved.startAmount === "number" ? saved.startAmount : null,
      categories: normalizeCategories(saved.categories),
      transactions: Array.isArray(saved.transactions) ? saved.transactions : [],
      reports: Array.isArray(saved.reports) ? saved.reports : []
    };
  } catch {
    return fallback;
  }
}

function normalizeCategories(categories) {
  const merged = [...DEFAULT_CATEGORIES, ...(Array.isArray(categories) ? categories : [])];
  return [...new Set(merged.map((item) => String(item).trim()).filter(Boolean))];
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function populateCategories() {
  [dom.expenseCategory, dom.editCategory].forEach((select) => {
    select.innerHTML = "";
    state.categories.forEach((category) => {
      const option = document.createElement("option");
      option.value = category;
      option.textContent = category;
      select.appendChild(option);
    });
  });
}

function switchView(viewId) {
  document.querySelectorAll(".nav-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === viewId);
  });
  document.querySelectorAll(".view").forEach((view) => {
    view.classList.toggle("active", view.id === viewId);
  });
}

function addTransaction(input) {
  const createdAt = input.createdAt || new Date().toISOString();
  state.transactions.push({
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    createdAt,
    type: input.type,
    amount: input.amount,
    category: input.category,
    detail: input.detail
  });
  selectedCalendarDate = toDateInputValue(createdAt);
  const selectedDate = new Date(createdAt);
  if (!Number.isNaN(selectedDate.getTime())) {
    calendarCursor = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
  }
  saveState();
  render();
}

function calculateSnapshot(source = state) {
  const incomeTotal = source.transactions
    .filter((item) => item.type === "income")
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const expenseTotal = source.transactions
    .filter((item) => item.type === "expense")
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const startAmount = Number(source.startAmount || 0);
  const balance = startAmount + incomeTotal - expenseTotal;
  const categorySummary = source.transactions
    .filter((item) => item.type === "expense")
    .reduce((summary, item) => {
      const category = item.category || "ไม่ระบุ";
      summary[category] = (summary[category] || 0) + Number(item.amount || 0);
      return summary;
    }, {});

  const categories = Object.entries(categorySummary)
    .map(([category, amount]) => ({
      category,
      amount,
      percent: expenseTotal ? (amount / expenseTotal) * 100 : 0
    }))
    .sort((a, b) => b.amount - a.amount);

  return { startAmount, incomeTotal, expenseTotal, balance, categories };
}

function render() {
  const totals = calculateSnapshot();
  dom.startAmountCard.textContent = formatMoney(totals.startAmount);
  dom.incomeCard.textContent = formatMoney(totals.incomeTotal);
  dom.expenseCard.textContent = formatMoney(totals.expenseTotal);
  dom.balanceCard.textContent = formatMoney(totals.balance);
  renderCategorySummary(totals.categories);
  renderTransactions();
  renderChart(totals.categories);
  renderCalendar();
}

function renderCategorySummary(categories) {
  dom.categorySummaryBody.innerHTML = "";
  if (!categories.length) {
    dom.categorySummaryBody.innerHTML = `<tr><td class="empty-row" colspan="3">ยังไม่มีรายจ่าย</td></tr>`;
    return;
  }

  categories.forEach((item) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${escapeHtml(item.category)}</td>
      <td>${formatMoney(item.amount)}</td>
      <td>${item.percent.toFixed(1)}%</td>
    `;
    dom.categorySummaryBody.appendChild(row);
  });
}

function renderTransactions() {
  const query = dom.searchInput.value.trim().toLowerCase();
  const sort = dom.sortSelect.value;
  const filtered = state.transactions
    .filter((item) => {
      const category = (item.category || "").toLowerCase();
      const detail = (item.detail || "").toLowerCase();
      return !query || category.includes(query) || detail.includes(query);
    })
    .sort((a, b) => {
      if (sort === "oldest") return new Date(a.createdAt) - new Date(b.createdAt);
      if (sort === "amountDesc") return b.amount - a.amount;
      if (sort === "amountAsc") return a.amount - b.amount;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

  dom.transactionBody.innerHTML = "";
  if (!filtered.length) {
    dom.transactionBody.innerHTML = `<tr><td class="empty-row" colspan="7">ไม่พบรายการ</td></tr>`;
    return;
  }

  filtered.forEach((item, index) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${index + 1}</td>
      <td>${formatDateTime(item.createdAt)}</td>
      <td>${item.type === "income" ? "รายรับ" : "รายจ่าย"}</td>
      <td>${formatMoney(item.amount)}</td>
      <td>${escapeHtml(item.category || "-")}</td>
      <td>${escapeHtml(item.detail || "-")}</td>
      <td>
        <div class="row-actions">
          <button class="small-btn" type="button" data-edit="${item.id}">แก้ไข</button>
          <button class="small-btn delete" type="button" data-delete="${item.id}">ลบ</button>
        </div>
      </td>
    `;
    dom.transactionBody.appendChild(row);
  });

  dom.transactionBody.querySelectorAll("[data-edit]").forEach((button) => {
    button.addEventListener("click", () => openEdit(button.dataset.edit));
  });
  dom.transactionBody.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => deleteTransaction(button.dataset.delete));
  });
}

function renderChart(categories) {
  const hasData = categories.length > 0;
  dom.emptyChart.style.display = hasData ? "none" : "block";
  dom.expenseChart.style.display = hasData ? "block" : "none";

  if (!window.Chart) {
    dom.emptyChart.style.display = "block";
    dom.emptyChart.textContent = hasData ? "โหลดกราฟไม่สำเร็จ แต่ตารางสรุปยังใช้งานได้" : "ยังไม่มีรายจ่ายในรอบนี้";
    dom.expenseChart.style.display = "none";
    return;
  }

  dom.emptyChart.textContent = "ยังไม่มีรายจ่ายในรอบนี้";

  const data = {
    labels: categories.map((item) => item.category),
    datasets: [
      {
        data: categories.map((item) => item.amount),
        backgroundColor: ["#138a4a", "#7ab893", "#1f5f3b", "#a8d5b9", "#4c9d70", "#d7eadf", "#0f6f3d"],
        borderColor: "#ffffff",
        borderWidth: 2
      }
    ]
  };

  try {
    if (!expenseChart) {
      expenseChart = new Chart(dom.expenseChart, {
        type: "pie",
        data,
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: "bottom",
              labels: {
                boxWidth: 12,
                color: "#1d2521",
                font: { family: "system-ui" }
              }
            }
          }
        }
      });
      return;
    }

    expenseChart.data = data;
    expenseChart.update();
  } catch (error) {
    console.error(error);
    dom.emptyChart.style.display = "block";
    dom.emptyChart.textContent = "โหลดกราฟไม่สำเร็จ แต่ตารางสรุปยังใช้งานได้";
    dom.expenseChart.style.display = "none";
  }
}

function renderCalendar() {
  if (!dom.calendarGrid) return;
  const year = calendarCursor.getFullYear();
  const month = calendarCursor.getMonth();
  const firstDay = new Date(year, month, 1);
  const startDate = new Date(year, month, 1 - firstDay.getDay());
  const todayKey = toDateInputValue(new Date());

  dom.calendarMonthLabel.textContent = new Intl.DateTimeFormat("th-TH", { month: "long", year: "numeric" }).format(firstDay);
  dom.calendarGrid.innerHTML = "";

  for (let index = 0; index < 42; index += 1) {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + index);
    const dateKey = toDateInputValue(date);
    const dayExpenses = getTransactionsByDay(dateKey).filter((item) => item.type === "expense");
    const expenseTotal = dayExpenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const button = document.createElement("button");
    button.type = "button";
    button.className = [
      "calendar-day",
      date.getMonth() === month ? "" : "outside-month",
      dateKey === todayKey ? "today" : "",
      dateKey === selectedCalendarDate ? "selected" : ""
    ].filter(Boolean).join(" ");
    button.dataset.date = dateKey;
    button.innerHTML = `
      <span class="day-number">${date.getDate()}</span>
      ${expenseTotal ? `<span class="day-total">${formatMoney(expenseTotal)}</span><span class="day-count">${dayExpenses.length} รายการ</span>` : ""}
    `;
    button.addEventListener("click", () => {
      selectedCalendarDate = dateKey;
      calendarCursor = new Date(date.getFullYear(), date.getMonth(), 1);
      renderCalendar();
    });
    dom.calendarGrid.appendChild(button);
  }

  renderSelectedDay();
}

function renderSelectedDay() {
  const dayTransactions = getTransactionsByDay(selectedCalendarDate).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  const expenseItems = dayTransactions.filter((item) => item.type === "expense");
  const incomeItems = dayTransactions.filter((item) => item.type === "income");
  const expenseTotal = expenseItems.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const incomeTotal = incomeItems.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  dom.selectedDayTitle.textContent = formatLongDate(selectedCalendarDate);
  dom.selectedDaySummary.textContent = `รายจ่าย ${formatMoney(expenseTotal)} | รายรับ ${formatMoney(incomeTotal)} | รวม ${dayTransactions.length} รายการ`;
  dom.selectedDayList.innerHTML = "";

  if (!dayTransactions.length) {
    dom.selectedDayList.innerHTML = `<p class="empty-row">วันนี้ยังไม่มีรายการ</p>`;
    return;
  }

  dayTransactions.forEach((item) => {
    const article = document.createElement("article");
    article.className = "day-item";
    article.innerHTML = `
      <strong>
        <span>${item.type === "income" ? "รายรับ" : escapeHtml(item.category || "รายจ่าย")}</span>
        <span>${formatMoney(item.amount)}</span>
      </strong>
      <p>${formatTime(item.createdAt)} ${item.detail ? `| ${escapeHtml(item.detail)}` : ""}</p>
    `;
    dom.selectedDayList.appendChild(article);
  });
}

function moveCalendarMonth(offset) {
  calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + offset, 1);
  renderCalendar();
}

function getTransactionsByDay(dateKey) {
  return state.transactions.filter((item) => toDateInputValue(item.createdAt) === dateKey);
}

function clearIncomeForm() {
  dom.incomeAmount.value = "";
  dom.incomeDate.value = "";
  dom.incomeAmount.focus();
}

function clearExpenseForm() {
  const selectedCategory = dom.expenseCategory.value;
  dom.expenseAmount.value = "";
  dom.expenseDetail.value = "";
  dom.expenseDate.value = "";
  dom.expenseCategory.value = selectedCategory || state.categories[0] || DEFAULT_CATEGORIES[0];
  dom.expenseAmount.focus();
}

function openEdit(id) {
  const transaction = state.transactions.find((item) => item.id === id);
  if (!transaction) return;
  dom.editId.value = transaction.id;
  dom.editType.value = transaction.type;
  dom.editAmount.value = transaction.amount;
  dom.editDate.value = toDateInputValue(transaction.createdAt);
  dom.editCategory.value = transaction.category || state.categories[0] || "";
  dom.editDetail.value = transaction.detail || "";
  syncEditFields();
  openModal(dom.editDialog);
}

function syncEditFields() {
  const isExpense = dom.editType.value === "expense";
  dom.editCategoryWrap.style.display = isExpense ? "grid" : "none";
  dom.editDetailWrap.style.display = isExpense ? "grid" : "none";
}

function deleteTransaction(id) {
  if (!confirm("ต้องการลบรายการนี้หรือไม่")) return;
  state.transactions = state.transactions.filter((item) => item.id !== id);
  saveState();
  render();
  showToast("ลบรายการแล้ว");
}

async function createAndDownloadCurrentReport() {
  if (state.startAmount === null) {
    openModal(dom.startDialog);
    showToast("กรุณากรอกเงินตั้งต้นก่อน");
    return;
  }
  const report = buildReportSnapshot();
  state.reports.unshift(report);
  saveState();
  closeSettings();
  try {
    await downloadReportPdf(report);
    showToast("สร้างรายงาน PDF และบันทึกประวัติแล้ว");
  } catch (error) {
    console.error(error);
    showToast("บันทึกประวัติแล้ว แต่สร้าง PDF ไม่สำเร็จ");
  }
}

function buildReportSnapshot() {
  const createdAt = new Date().toISOString();
  const totals = calculateSnapshot();
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    name: `รายงานรอบข้อมูล ${formatDateTime(createdAt)}`,
    createdAt,
    startAmount: state.startAmount,
    totals,
    transactions: state.transactions.map((item) => ({ ...item })),
    categories: state.categories.slice()
  };
}

async function downloadReportPdf(report) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  await addThaiFonts(doc);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 16;

  setPdfFont(doc, "bold");
  doc.setFontSize(16);
  doc.text("รายงานรายรับรายจ่าย", margin, y);
  y += 8;
  setPdfFont(doc, "normal");
  doc.setFontSize(10);
  doc.text(`วันที่สร้างรายงาน: ${formatDateTime(report.createdAt)}`, margin, y);
  y += 10;

  const rows = [
    ["เงินตั้งต้น", report.totals.startAmount],
    ["รายรับรวม", report.totals.incomeTotal],
    ["รายจ่ายรวม", report.totals.expenseTotal],
    ["เงินคงเหลือ", report.totals.balance]
  ];
  rows.forEach(([label, value]) => {
    doc.text(label, margin, y);
    doc.text(formatMoney(value), pageWidth - margin, y, { align: "right" });
    y += 7;
  });

  y = addSectionTitle(doc, "สรุปหมวดหมู่", y + 4, pageHeight, margin);
  y = addPdfTable(
    doc,
    y,
    ["หมวด", "จำนวนเงิน", "%"],
    report.totals.categories.map((item) => [item.category, formatMoney(item.amount), `${item.percent.toFixed(1)}%`]),
    [74, 48, 34],
    margin
  );

  y = addSectionTitle(doc, "รายการทั้งหมด", y + 6, pageHeight, margin);
  addPdfTable(
    doc,
    y,
    ["ลำดับ", "ประเภท", "หมวด", "รายละเอียด", "จำนวนเงิน"],
    report.transactions.map((item, index) => [
      String(index + 1),
      item.type === "income" ? "รายรับ" : "รายจ่าย",
      item.category || "-",
      item.detail || "-",
      formatMoney(item.amount)
    ]),
    [14, 25, 38, 72, 35],
    margin
  );

  doc.save(`${safeFilename(report.name)}.pdf`);
}

function addSectionTitle(doc, title, y, pageHeight, margin) {
  if (y > pageHeight - 22) {
    doc.addPage();
    y = 16;
  }
  setPdfFont(doc, "bold");
  doc.setFontSize(12);
  doc.text(title, margin, y);
  setPdfFont(doc, "normal");
  doc.setFontSize(9);
  return y + 6;
}

function addPdfTable(doc, startY, headers, rows, widths, margin) {
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = startY;
  const rowHeight = 7;

  const drawHeader = () => {
    if (y > pageHeight - 20) {
      doc.addPage();
      y = 16;
    }
    setPdfFont(doc, "bold");
    let x = margin;
    headers.forEach((header, index) => {
      doc.rect(x, y - 5, widths[index], rowHeight);
      doc.text(String(header), x + 2, y);
      x += widths[index];
    });
    setPdfFont(doc, "normal");
    y += rowHeight;
  };

  drawHeader();
  if (!rows.length) rows = [["-", "-", "-", "-", "-"].slice(0, headers.length)];

  rows.forEach((row) => {
    if (y > pageHeight - 14) {
      doc.addPage();
      y = 16;
      drawHeader();
    }
    let x = margin;
    row.forEach((cell, index) => {
      const text = doc.splitTextToSize(String(cell), widths[index] - 4)[0] || "";
      doc.rect(x, y - 5, widths[index], rowHeight);
      doc.text(text, x + 2, y);
      x += widths[index];
    });
    y += rowHeight;
  });
  return y;
}

function renderReportHistory() {
  dom.reportHistoryList.innerHTML = "";
  if (!state.reports.length) {
    dom.reportHistoryList.innerHTML = `<p class="empty-row">ยังไม่มีประวัติ PDF</p>`;
    return;
  }

  state.reports.forEach((report) => {
    const item = document.createElement("article");
    item.className = "report-item";
    item.innerHTML = `
      <div>
        <h3>${escapeHtml(report.name)}</h3>
        <div class="report-meta">
          <span>วันที่สร้าง: ${formatDate(report.createdAt)}</span>
          <span>เวลา: ${formatTime(report.createdAt)}</span>
          <span>คงเหลือ: ${formatMoney(report.totals.balance)}</span>
          <span>จำนวนรายการ: ${report.transactions.length}</span>
        </div>
      </div>
      <div class="report-actions">
        <button class="small-btn" type="button" data-view-report="${report.id}">ดูสรุป</button>
        <button class="small-btn" type="button" data-download-report="${report.id}">ดาวน์โหลดซ้ำ</button>
      </div>
    `;
    dom.reportHistoryList.appendChild(item);
  });

  dom.reportHistoryList.querySelectorAll("[data-view-report]").forEach((button) => {
    button.addEventListener("click", () => viewReportSummary(button.dataset.viewReport));
  });
  dom.reportHistoryList.querySelectorAll("[data-download-report]").forEach((button) => {
    button.addEventListener("click", async () => {
      const report = state.reports.find((item) => item.id === button.dataset.downloadReport);
      if (!report) return;
      try {
        await downloadReportPdf(report);
      } catch (error) {
        console.error(error);
        showToast("สร้าง PDF ซ้ำไม่สำเร็จ");
      }
    });
  });
}

async function addThaiFonts(doc) {
  if (addThaiFonts.loaded) {
    doc.addFileToVFS("NotoSansThai-Regular.ttf", addThaiFonts.regular);
    doc.addFileToVFS("NotoSansThai-Bold.ttf", addThaiFonts.bold);
    doc.addFont("NotoSansThai-Regular.ttf", "NotoSansThai", "normal");
    doc.addFont("NotoSansThai-Bold.ttf", "NotoSansThai", "bold");
    doc.setFont("NotoSansThai", "normal");
    return;
  }

  try {
    const [regular, bold] = await Promise.all([
      fontToBase64("vendor/NotoSansThai-Regular.ttf"),
      fontToBase64("vendor/NotoSansThai-Bold.ttf")
    ]);
    addThaiFonts.regular = regular;
    addThaiFonts.bold = bold;
    addThaiFonts.loaded = true;
    doc.addFileToVFS("NotoSansThai-Regular.ttf", regular);
    doc.addFileToVFS("NotoSansThai-Bold.ttf", bold);
    doc.addFont("NotoSansThai-Regular.ttf", "NotoSansThai", "normal");
    doc.addFont("NotoSansThai-Bold.ttf", "NotoSansThai", "bold");
    doc.setFont("NotoSansThai", "normal");
  } catch {
    doc.setFont("helvetica", "normal");
  }
}

async function fontToBase64(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Cannot load font: ${path}`);
  const buffer = await response.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function setPdfFont(doc, weight) {
  try {
    doc.setFont("NotoSansThai", weight);
  } catch {
    doc.setFont("helvetica", weight);
  }
}

function viewReportSummary(id) {
  const report = state.reports.find((item) => item.id === id);
  if (!report) return;
  dom.reportPreviewTitle.textContent = report.name;
  dom.reportPreviewMeta.textContent = `วันที่สร้าง ${formatDate(report.createdAt)} เวลา ${formatTime(report.createdAt)} | จำนวนรายการ ${report.transactions.length}`;
  dom.reportPreviewSummary.innerHTML = `
    <article><span>เงินตั้งต้น</span><strong>${formatMoney(report.totals.startAmount)}</strong></article>
    <article><span>รายรับรวม</span><strong>${formatMoney(report.totals.incomeTotal)}</strong></article>
    <article><span>รายจ่ายรวม</span><strong>${formatMoney(report.totals.expenseTotal)}</strong></article>
    <article><span>เงินคงเหลือ</span><strong>${formatMoney(report.totals.balance)}</strong></article>
  `;

  dom.reportPreviewCategories.innerHTML = "";
  if (!report.totals.categories.length) {
    dom.reportPreviewCategories.innerHTML = `<tr><td class="empty-row" colspan="3">ไม่มีรายจ่ายในรายงานนี้</td></tr>`;
  } else {
    report.totals.categories.forEach((item) => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${escapeHtml(item.category)}</td>
        <td>${formatMoney(item.amount)}</td>
        <td>${item.percent.toFixed(1)}%</td>
      `;
      dom.reportPreviewCategories.appendChild(row);
    });
  }

  dom.reportPreviewTransactions.innerHTML = "";
  if (!report.transactions.length) {
    dom.reportPreviewTransactions.innerHTML = `<tr><td class="empty-row" colspan="5">ไม่มีรายการในรายงานนี้</td></tr>`;
  } else {
    report.transactions.forEach((item, index) => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${index + 1}</td>
        <td>${item.type === "income" ? "รายรับ" : "รายจ่าย"}</td>
        <td>${escapeHtml(item.category || "-")}</td>
        <td>${escapeHtml(item.detail || "-")}</td>
        <td>${formatMoney(item.amount)}</td>
      `;
      dom.reportPreviewTransactions.appendChild(row);
    });
  }
  openModal(dom.reportPreviewDialog);
}

function requestReset() {
  closeSettings();
  if (!state.reports.length) {
    showToast("กรุณาสร้างรายงาน PDF ก่อนเริ่มรอบใหม่");
    return;
  }
  openModal(dom.confirmResetDialog);
}

function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ledger-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  closeSettings();
}

function importData(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);
      state = {
        startAmount: typeof imported.startAmount === "number" ? imported.startAmount : null,
        categories: normalizeCategories(imported.categories),
        transactions: Array.isArray(imported.transactions) ? imported.transactions : [],
        reports: Array.isArray(imported.reports) ? imported.reports : []
      };
      saveState();
      populateCategories();
      render();
      if (state.startAmount === null) openModal(dom.startDialog);
      showToast("นำเข้าข้อมูลแล้ว");
    } catch {
      showToast("ไฟล์ JSON ไม่ถูกต้อง");
    } finally {
      dom.importInput.value = "";
      closeSettings();
    }
  };
  reader.readAsText(file);
}

function ensureStarted(callback) {
  if (state.startAmount === null) {
    openModal(dom.startDialog);
    showToast("กรุณากรอกเงินตั้งต้นก่อน");
    return;
  }
  callback();
}

function openModal(dialog) {
  if (typeof dialog.showModal === "function") {
    dialog.showModal();
  } else {
    alert("เบราว์เซอร์นี้ไม่รองรับ dialog กรุณาอัปเดต Safari");
  }
}

function closeSettings() {
  dom.settingsMenu.classList.remove("open");
  dom.settingsToggle.setAttribute("aria-expanded", "false");
}

function parseAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

function resolveEntryDate(dateValue, baseIso = new Date().toISOString()) {
  if (!dateValue) return new Date().toISOString();
  const base = new Date(baseIso);
  const fallback = Number.isNaN(base.getTime()) ? new Date() : base;
  const [year, month, day] = dateValue.split("-").map(Number);
  if (!year || !month || !day) return fallback.toISOString();
  return new Date(
    year,
    month - 1,
    day,
    fallback.getHours(),
    fallback.getMinutes(),
    fallback.getSeconds(),
    fallback.getMilliseconds()
  ).toISOString();
}

function toDateInputValue(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return toDateInputValue(new Date());
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatMoney(value) {
  return `${new Intl.NumberFormat("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(value || 0))} บาท`;
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat("th-TH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatDate(value) {
  return new Intl.DateTimeFormat("th-TH", { year: "numeric", month: "short", day: "numeric" }).format(new Date(value));
}

function formatLongDate(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat("th-TH", { weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(
    new Date(year, month - 1, day)
  );
}

function formatTime(value) {
  return new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function safeFilename(value) {
  return String(value).replace(/[\\/:*?"<>|]/g, "-").slice(0, 90);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => dom.toast.classList.remove("show"), 2600);
}
