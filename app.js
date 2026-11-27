const API = 'api.php';
const $ = (id) => document.getElementById(id);

let editingId = null;   // null = "add" mode
let cache = [];         // last fetched rows (for edit)

const money = (n) => Number(n || 0).toFixed(2);

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function api(params, body) {
  const url = API + '?' + new URLSearchParams(params).toString();
  const options = body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : {};

  const res = await fetch(url, options);
  let json;
  try { json = await res.json(); }
  catch { throw new Error('Invalid server response.'); }

  if (!res.ok) throw new Error(json.error || 'Request failed.');
  return json;
}

/* ---------- Load + render ---------- */

async function loadExpenses() {
  const params = { action: 'list' };
  if ($('fromDate').value) params.from = $('fromDate').value;
  if ($('toDate').value)   params.to   = $('toDate').value;

  try {
    const { data, total } = await api(params);
    cache = data;

    $('expenseBody').innerHTML = data.length
      ? data.map((r) => `
          <tr>
            <td>${esc(r.expense_date)}</td>
            <td><span class="badge">${esc(r.category)}</span></td>
            <td>${esc(r.description) || '<span style="color:#9ca3af">—</span>'}</td>
            <td class="right">${money(r.amount)}</td>
            <td class="actions">
              <button type="button" data-edit="${r.id}">Edit</button>
              <button type="button" class="danger" data-del="${r.id}">Delete</button>
            </td>
          </tr>`).join('')
      : '<tr><td colspan="5" class="empty">No expenses yet.</td></tr>';

    $('totalAmount').textContent = money(total);
  } catch (err) {
    alert(err.message);
  }
}

/* ---------- Form ---------- */

function resetForm() {
  editingId = null;
  $('expenseForm').reset();
  $('date').value = todayISO();
  $('formTitle').textContent = 'Add expense';
  $('saveBtn').textContent = 'Save';
  $('cancelBtn').hidden = true;
}

function startEdit(id) {
  const row = cache.find((r) => Number(r.id) === id);
  if (!row) return;

  editingId = id;
  $('date').value        = row.expense_date;
  $('category').value    = row.category;
  $('description').value = row.description || '';
  $('amount').value      = row.amount;

  $('formTitle').textContent = 'Edit expense';
  $('saveBtn').textContent   = 'Update';
  $('cancelBtn').hidden      = false;

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- Delete ---------- */

async function removeExpense(id) {
  if (!confirm('Delete this expense?')) return;
  try {
    await api({ action: 'delete' }, { id });
    if (editingId === id) resetForm();
    await loadExpenses();
  } catch (err) {
    alert(err.message);
  }
}

/* ---------- Events ---------- */

$('expenseForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const payload = {
    expense_date: $('date').value,
    category:     $('category').value,
    description:  $('description').value.trim(),
    amount:       $('amount').value,
  };

  try {
    if (editingId) {
      await api({ action: 'update' }, { ...payload, id: editingId });
    } else {
      await api({ action: 'create' }, payload);
    }
    resetForm();
    await loadExpenses();
  } catch (err) {
    alert(err.message);
  }
});

$('cancelBtn').addEventListener('click', resetForm);

$('expenseBody').addEventListener('click', (e) => {
  const editId = e.target.dataset.edit;
  const delId  = e.target.dataset.del;
  if (editId) startEdit(Number(editId));
  if (delId)  removeExpense(Number(delId));
});

$('filterBtn').addEventListener('click', loadExpenses);
$('clearFilterBtn').addEventListener('click', () => {
  $('fromDate').value = '';
  $('toDate').value   = '';
  loadExpenses();
});

/* ---------- Init ---------- */
$('date').value = todayISO();
loadExpenses();