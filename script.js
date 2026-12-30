const STORAGE_KEY = "certivault_certificates";
let certificates = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");

const pages = {
  dashboard: document.getElementById("dashboardPage"),
  certificates: document.getElementById("certificatesPage"),
  add: document.getElementById("addPage")
};

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(certificates));
  } catch (error) {
    showToast("Browser storage is full. Try a smaller file.");
    throw error;
  }
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2600);
}

function navigate(page) {
  Object.entries(pages).forEach(([name, element]) => {
    element.classList.toggle("hidden", name !== page);
  });
  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });
  document.getElementById("pageTitle").textContent =
    page === "add" ? "Add Certificate" : page === "certificates" ? "My Certificates" : "Dashboard";
  if (page === "certificates") renderAll();
  if (page === "dashboard") renderDashboard();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => navigate(button.dataset.page));
});
["headerAdd", "welcomeAdd"].forEach(id =>
  document.getElementById(id).addEventListener("click", () => navigate("add"))
);
document.getElementById("viewAll").addEventListener("click", () => navigate("certificates"));

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[char]);
}

function cardHTML(cert) {
  const date = cert.issueDate ? new Date(cert.issueDate + "T00:00:00").toLocaleDateString("en-IN", {
    day: "2-digit", month: "short", year: "numeric"
  }) : "Date not specified";
  return `<article class="cert-card">
    <div class="cert-top"><div class="cert-symbol">✧</div><span class="badge">${escapeHTML(cert.category)}</span></div>
    <h3>${escapeHTML(cert.name)}</h3>
    <p class="cert-org">${escapeHTML(cert.organization)}</p>
    <p class="cert-date">Issued: ${date}</p>
    <div class="cert-actions">
      ${cert.fileData ? `<button class="small-btn" data-view="${cert.id}">View file</button>` : `<span class="small-btn">No file attached</span>`}
      <button class="small-btn" data-edit="${cert.id}">Edit</button>
      <button class="small-btn delete" data-delete="${cert.id}">Delete</button>
    </div>
  </article>`;
}

function emptyHTML(message) {
  return `<div class="empty-state"><strong>${message}</strong><span>Add a certificate to start building your collection.</span></div>`;
}

function renderDashboard() {
  document.getElementById("totalCount").textContent = certificates.length;
  document.getElementById("categoryCount").textContent = new Set(certificates.map(c => c.category)).size;
  const year = new Date().getFullYear();
  document.getElementById("yearCount").textContent =
    certificates.filter(c => c.createdAt && new Date(c.createdAt).getFullYear() === year).length;
  const recent = [...certificates].sort((a,b) => b.createdAt - a.createdAt).slice(0,3);
  document.getElementById("recentGrid").innerHTML =
    recent.length ? recent.map(cardHTML).join("") : emptyHTML("No certificates yet");
  attachCardActions();
}

function renderAll() {
  const query = document.getElementById("searchInput").value.toLowerCase().trim();
  const category = document.getElementById("categoryFilter").value;
  const filtered = certificates.filter(c =>
    (c.name.toLowerCase().includes(query) || c.organization.toLowerCase().includes(query)) &&
    (!category || c.category === category)
  ).sort((a,b) => b.createdAt - a.createdAt);
  document.getElementById("allGrid").innerHTML =
    filtered.length ? filtered.map(cardHTML).join("") : emptyHTML("No matching certificates");
  attachCardActions();
  updateCategoryFilter();
}

function updateCategoryFilter() {
  const select = document.getElementById("categoryFilter");
  const current = select.value;
  const categories = [...new Set(certificates.map(c => c.category))].sort();
  select.innerHTML = '<option value="">All categories</option>' +
    categories.map(c => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("");
  select.value = categories.includes(current) ? current : "";
}

document.getElementById("searchInput").addEventListener("input", renderAll);
document.getElementById("categoryFilter").addEventListener("change", renderAll);

document.getElementById("certificateForm").addEventListener("submit", async event => {
  event.preventDefault();
  const file = document.getElementById("certificateFile").files[0];
  let fileData = "";
  let fileName = "";
  let fileType = "";

  if (file) {
    const allowed = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) {
      showToast("Please choose a PDF or image file.");
      return;
    }
    if (file.size > 900 * 1024) {
      showToast("Please choose a file smaller than 900 KB for browser storage.");
      return;
    }
    fileData = await readFile(file);
    fileName = file.name;
    fileType = file.type;
  }

  const cert = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    name: document.getElementById("certName").value.trim(),
    organization: document.getElementById("organization").value.trim(),
    category: document.getElementById("category").value,
    issueDate: document.getElementById("issueDate").value,
    certificateId: document.getElementById("certificateId").value.trim(),
    fileData, fileName, fileType,
    createdAt: Date.now()
  };

  certificates.push(cert);
  try {
    save();
    event.target.reset();
    showToast("Certificate saved successfully!");
    navigate("certificates");
  } catch (error) {
    certificates = certificates.filter(item => item.id !== cert.id);
  }
});

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function attachCardActions() {
  document.querySelectorAll("[data-delete]").forEach(button => {
    button.addEventListener("click", () => {
      if (!confirm("Delete this certificate?")) return;
      certificates = certificates.filter(c => c.id !== button.dataset.delete);
      save();
      renderDashboard();
      renderAll();
      showToast("Certificate deleted.");
    });
  });
  document.querySelectorAll("[data-view]").forEach(button => {
    button.addEventListener("click", () => viewCertificate(button.dataset.view));
  });
  document.querySelectorAll("[data-edit]").forEach(button => {
    button.addEventListener("click", () => editCertificate(button.dataset.edit));
  });
}

function viewCertificate(id) {
  const cert = certificates.find(c => c.id === id);
  if (!cert || !cert.fileData) return;
  const content = document.getElementById("previewContent");
  content.innerHTML = `<h2>${escapeHTML(cert.name)}</h2><p>${escapeHTML(cert.organization)}</p>`;
  if (cert.fileType === "application/pdf") {
    content.insertAdjacentHTML("beforeend", `<iframe class="preview-frame" title="Certificate PDF"></iframe>`);
    content.querySelector("iframe").src = cert.fileData;
  } else {
    content.insertAdjacentHTML("beforeend", `<img class="preview-image" alt="Certificate preview">`);
    content.querySelector("img").src = cert.fileData;
  }
  document.getElementById("previewModal").classList.remove("hidden");
}

function editCertificate(id) {
  const cert = certificates.find(c => c.id === id);
  if (!cert) return;
  document.getElementById("certName").value = cert.name;
  document.getElementById("organization").value = cert.organization;
  document.getElementById("category").value = cert.category;
  document.getElementById("issueDate").value = cert.issueDate || "";
  document.getElementById("certificateId").value = cert.certificateId || "";
  certificates = certificates.filter(c => c.id !== id);
  save();
  navigate("add");
  showToast("Update the details and save the certificate again. Reattach the file if needed.");
}

document.getElementById("closeModal").addEventListener("click", () =>
  document.getElementById("previewModal").classList.add("hidden")
);
document.getElementById("previewModal").addEventListener("click", event => {
  if (event.target.id === "previewModal") event.currentTarget.classList.add("hidden");
});

renderDashboard();
updateCategoryFilter();
