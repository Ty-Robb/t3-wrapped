const byId = (id) => document.getElementById(id);
const preview = byId("preview");
const save = byId("save");
const file = byId("file");
let current = JSON.parse(byId("report").textContent) ?? exampleUsage();
let selected = "press";

function draw() {
  preview.replaceChildren();
  save.disabled = true;
  for (const button of byId("styles").children) {
    button.setAttribute("aria-pressed", String(button.value === selected));
  }
  if (!current) return;
  const { first, last, total, active, streak, example } = current;
  byId("status").textContent =
    (example
      ? "Sample data"
      : current.machines === 1
        ? "Local summary"
        : current.machines + " machines") +
    "  ·  " +
    first +
    " to " +
    last;
  const stats =
    total.toLocaleString("en-GB") +
    " tokens · " +
    active +
    " active " +
    (active === 1 ? "day" : "days") +
    " · " +
    streak +
    "-day streak";
  byId("stats").textContent = stats;
  byId("error").textContent = "";
  try {
    const canvas = renderCard(selected, current);
    canvas.setAttribute("role", "img");
    canvas.setAttribute(
      "aria-label",
      styles[selected].name + ". " + byId("status").textContent + ". " + stats,
    );
    preview.append(canvas);
    save.textContent = example ? "Download sample PNG" : "Download PNG";
    save.disabled = false;
  } catch {
    byId("error").textContent =
      "Could not draw this style. Try another style or a current desktop browser.";
  }
}

for (const [id, { name, accent }] of Object.entries(styles)) {
  const button = document.createElement("button");
  button.textContent = name;
  button.value = id;
  button.style.setProperty("--accent", accent);
  button.onclick = () => {
    selected = id;
    draw();
  };
  byId("styles").append(button);
}

file.onchange = async () => {
  const inputs = [...file.files];
  if (!inputs.length) return;
  file.disabled = true;
  current = null;
  byId("status").textContent = "Reading local usage…";
  byId("stats").textContent = "";
  byId("error").textContent = "";
  save.textContent = "Download PNG";
  draw();
  try {
    let data;
    try {
      data = await Promise.all(inputs.map(async (input) => JSON.parse(await input.text())));
    } catch {
      throw new Error("Choose a readable JSON usage summary.");
    }
    current = readUsage(...data);
    draw();
  } catch (error) {
    byId("status").textContent = "No report loaded";
    byId("error").textContent = error.message;
  } finally {
    file.value = "";
    file.disabled = false;
  }
};

save.onclick = () => {
  const link = document.createElement("a");
  link.download =
    (current.example ? "sample-" : "") + "wrapped-" + current.year + "-" + selected + ".png";
  link.href = preview.firstChild.toDataURL();
  link.click();
};
draw();
