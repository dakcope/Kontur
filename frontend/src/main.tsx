import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import Markdown from "react-markdown";
import "@fontsource-variable/manrope";
import {
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Layers,
  GraduationCap,
  MessagesSquare,
  Sun,
  Moon,
  LogOut,
  Bell,
  Users,
  Check,
  Plus,
  ChevronRight,
  Search,
  Menu,
  X,
  Settings2,
  FileText,
  Lock,
  Send,
  ChartNoAxesColumn,
  Eye,
  EyeOff,
} from "lucide-react";
import "./style.css";
type Data = Record<string, any>;
type Item = any;
const api = "/api/v1/";
const dt = (s: number) =>
  s
    ? new Date(s * 1000).toLocaleString("ru", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "Без ограничений";
import { local, seconds } from "./date";
let warn = (s: string) => alert(s);
async function call(path: string, d?: Item) {
  const r = await fetch(api + path, {
    method: d === undefined ? "GET" : "POST",
    headers: {
      "X-Kontur": "1",
      ...(d instanceof FormData ? {} : { "Content-Type": "application/json" }),
    },
    body: d instanceof FormData ? d : JSON.stringify(d),
  }).catch(() => {
    throw Error("Нет связи с сервером");
  });
  if (r.status === 401 && path !== "state") location.reload();
  const x = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Object.assign(
      Error(typeof x.detail === "string" ? x.detail : "Проверьте данные"),
      { status: r.status },
    );
  return x;
}
window.addEventListener("unhandledrejection", (e) => warn(e.reason.message));
function Mark() {
  return (
    <strong className="brand">
      <svg width="35" height="35" viewBox="0 0 40 40">
        {[0, 1, 2].map((n) => (
          <rect
            key={n}
            x={3 + 5 * n}
            y={3 + 5 * n}
            width="23"
            height="23"
            rx="8"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
          />
        ))}
      </svg>
      Контур
    </strong>
  );
}
function Art({ n = 0 }: { n?: number }) {
  const k = n % 3;
  return (
    <svg className="art" viewBox="0 0 360 220" aria-hidden="true">
      {Array.from({ length: 18 }, (_, j) => {
        const a = j / 17;
        return (
          <g
            key={j}
            stroke="#202522"
            strokeWidth="1.6"
            fill={["#c2f67b", "#b6adfb", "#ffae79"][k]}
            transform={
              "translate(" +
              (98 + a * 160) +
              " " +
              (146 - a * 72) +
              ") rotate(" +
              (a * 125 - 30) +
              ")"
            }
          >
            {k === 1 ? (
              <rect x="-64" y="-64" width="128" height="128" rx="29" />
            ) : k === 2 ? (
              <path d="M0 -77L76 54Q80 66 66 66H-66Q-80 66 -76 54Z" />
            ) : (
              <ellipse rx="65" ry="81" />
            )}
            <circle r="28" fill="#222622" strokeWidth="2" />
          </g>
        );
      })}
    </svg>
  );
}
function Form({
  children,
  submit,
  cls = "",
}: {
  children: React.ReactNode;
  submit: (v: Data) => any;
  cls?: string;
}) {
  const [busy, set] = useState(false);
  return (
    <form
      className={cls}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = e.currentTarget;
        set(true);
        try {
          await submit(Object.fromEntries(new FormData(f)));
          f.reset();
        } catch (e: any) {
          warn(e.message);
        } finally {
          set(false);
        }
      }}
    >
      <fieldset disabled={busy}>{children}</fieldset>
    </form>
  );
}
function Login({ change, refresh }: { change: boolean; refresh: () => any }) {
  const [show, set] = useState(false);
  return (
    <div className="login">
      <div className="poster">
        <Mark />
        <div>
          <small>ПРАКТИКУМ / PYTHON</small>
          <h1>
            От первой строки
            <br />
            до архитектуры.
          </h1>
        </div>
        <Art />
        <b>01 — 03　 Junior / Middle / Senior</b>
      </div>
      <section>
        <Mark />
        <div>
          <h1>{change ? "Новый пароль" : "Вход в Контур"}</h1>
          <p>
            {change
              ? "Минимум 10 символов. Затем войдите снова."
              : "Введите данные своей учётной записи."}
          </p>
          <Form
            submit={async (d) => {
              await call(change ? "password" : "login", d);
              await refresh();
            }}
          >
            {!change && (
              <label>
                Логин
                <input
                  name="login"
                  autoComplete="username"
                  required
                  placeholder="Ваш логин"
                />
              </label>
            )}
            <label>
              Пароль
              <div className="relative">
                <input
                  name="password"
                  autoComplete={change ? "new-password" : "current-password"}
                  type={show ? "text" : "password"}
                  required
                  placeholder="Ваш пароль"
                />
                <button
                  className="show"
                  type="button"
                  aria-label="Показать или скрыть пароль"
                  onClick={() => set(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
            <button className="primary">
              {change ? "Сменить пароль" : "Войти"} <ArrowRight />
            </button>
          </Form>
        </div>
      </section>
    </div>
  );
}
const roles: Data = {
  student: "Ученик",
  admin: "Администратор",
  teacher: "Преподаватель",
};
const nav: [string, string, typeof Layers][] = [
  ["home", "Главная", Layers],
  ["catalog", "Каталог", BookOpen],
  ["mine", "Моё обучение", GraduationCap],
  ["messages", "Сообщения", MessagesSquare],
  ["studio", "Преподавание", Settings2],
  ["people", "Управление", Users],
];
function App() {
  const [s, set] = useState<Item>(),
    [toast, msg] = useState(""),
    [page, go] = useState<Item>(JSON.parse(sessionStorage.page || '["home"]')),
    [dark, theme] = useState(
      localStorage.theme
        ? localStorage.theme === "dark"
        : matchMedia("(prefers-color-scheme: dark)").matches,
    ),
    [mobile, toggle] = useState(false),
    [query, search] = useState("");
  const timer = useRef(0);
  warn = (t) => {
    msg(t);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => msg(""), 5000);
  };
  function jump(...args: Item[]) {
    sessionStorage.page = JSON.stringify(args);
    go(args);
    toggle(false);
    search("");
    window.scrollTo(0, 0);
  }
  async function refresh() {
    try {
      set(await call("state"));
    } catch (e: any) {
      if (e.status === 401) {
        set(null);
        jump("home");
      } else warn(e.message);
    }
  }
  useEffect(() => {
    refresh();
    let t = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 25000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const notice = toast && (
    <button className="toast" role="status" onClick={() => msg("")}>
      {toast}
      <X />
    </button>
  );
  if (!s || s.me.change)
    return (
      <>
        {notice}
        {s === undefined ? (
          <p>Загрузка…</p>
        ) : (
          <Login change={s?.me.change} refresh={refresh} />
        )}
      </>
    );
  const { me, courses, people, events } = s;
  const [p, id, lid, peer] = page;
  const c = courses.find((x: Item) => x.id === id);
  const name = (i: number) => people.find((x: Item) => x.id === i)?.login;
  const notes = events.filter((x: Item) => x.kind === "notice").reverse(),
    unread = notes.filter((x: Item) => !x.data.read);
  const mine = courses.filter((x: Item) => x.joined),
    managed = courses.filter((x: Item) => x.edit);
  const teachers = people.filter((x: Item) => x.role !== "student");
  const perform = async (path: string, d: Data = {}, message = "") => {
    let result = await call(path, d);
    await refresh();
    if (message) warn(message);
    return result;
  };
  const act = (op: string, d: Data = {}) =>
    perform("course/" + id + "/" + op, d);
  const progress = (x: Item) =>
    x.lessons.filter((l: Item) => l.progress?.done && !l.final).length;
  const next = (x: Item) =>
    x.lessons.find((l: Item) => l.progress && !l.progress.done) ||
    x.lessons.find((l: Item) => l.progress);
  const focus =
    mine.find((x: Item) => next(x) && !next(x).progress.done) ||
    mine[0] ||
    courses[0];
  const card = (x: Item) => (
    <button className="card" key={x.id} onClick={() => jump("course", x.id)}>
      <div className={"cover bg" + ((x.id - 1) % 3)}>
        <Art n={x.id - 1} />
        <small>КУРС / {String(x.id).padStart(2, "0")}</small>
      </div>
      <section>
        <h3>
          {x.title}
          <ArrowRight />
        </h3>
        <p>{x.description}</p>
        <div className="row">
          <BookOpen />
          {
            x.lessons.filter((l: Item) => !l.final && l.start !== null).length
          }{" "}
          ур.{x.joined && <b className="pill">Зачтено {progress(x)}</b>}
          {x.edit && <b className="pill">Автор</b>}
        </div>
      </section>
    </button>
  );
  const grid = (list: Item[]) =>
    list.length ? (
      <div className="grid">{list.map(card)}</div>
    ) : (
      <p>Здесь пока нет курсов.</p>
    );
  const courseForm = (
    <Form
      submit={async (d) => {
        await perform(
          "manage/" + (me.role === "admin" ? "course" : "propose"),
          { ...d, owner: Number(d.owner) },
          me.role === "admin" ? "Курс создан" : "Заявка отправлена",
        );
      }}
    >
      <h3>{me.role === "admin" ? "Создать курс" : "Предложить курс"}</h3>
      <input required name="title" placeholder="Название курса" />
      <textarea name="description" placeholder="Описание" />
      {me.role === "admin" && (
        <label>
          Владелец
          <select name="owner">
            {teachers.map((x: Item) => (
              <option value={x.id} key={x.id}>
                {x.login}
              </option>
            ))}
          </select>
        </label>
      )}
      <button className="primary">
        <Plus />
        {me.role === "admin" ? "Создать" : "Отправить"}
      </button>
    </Form>
  );
  const proposals = events
    .filter((r: Item) => r.kind === "proposal")
    .map((r: Item) => (
      <div className="line" key={r.id}>
        <div>
          {r.data.title} · {name(r.uid)}
          <p>{r.data.description}</p>
        </div>
        {r.data.status === "pending" && me.role === "admin"
          ? [true, false].map((yes) => (
              <button
                key={String(yes)}
                onClick={() => perform("manage/decision", { id: r.id, yes })}
              >
                {yes ? "Принять" : "Отклонить"}
              </button>
            ))
          : r.data.status === "pending"
            ? "На рассмотрении"
            : r.data.status}
      </div>
    ));
  const find = (
    <label className="find">
      <Search />
      <input
        placeholder="Поиск"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
    </label>
  );
  const matches = (v: string) =>
    v.toLowerCase().includes(query.trim().toLowerCase());
  const back = (
    <button className="plain" onClick={() => jump("course", id)}>
      <ArrowLeft />
      {c?.title}
    </button>
  );
  const links = nav.slice(
    0,
    me.role === "admin" ? 6 : me.role === "teacher" ? 5 : 4,
  );
  const privateRows = events.filter((r: Item) => r.kind === "private");
  const key = (r: Item) =>
    [r.cid, r.data.lid, r.uid === me.id ? r.data.to : r.uid].join("/");
  const dialogs = Array.from(
    new Map<string, Item>(privateRows.map((r: Item) => [key(r), r])).values(),
  ).reverse();
  const thread = privateRows.filter(
    (r: Item) => key(r) === [id, lid, peer].join("/"),
  );
  return (
    <>
      {notice}
      <aside className={mobile ? "visible" : ""}>
        <Mark />
        <button
          className="close"
          onClick={() => toggle(false)}
          aria-label="Закрыть"
        >
          <X />
        </button>
        <small>РАБОЧЕЕ МЕСТО</small>
        {links.map(([k, t, I]) => (
          <button
            key={k}
            className={p === k ? "active" : ""}
            onClick={() => jump(k)}
          >
            <I />
            {t}
            {k === "messages" && unread.some((r: Item) => r.data.peer > 0) && (
              <i />
            )}
          </button>
        ))}
        <footer>
          <span className="avatar">{me.login[0].toUpperCase()}</span>
          <div>
            <b>{me.login}</b>
            <p>{roles[me.role]}</p>
          </div>
          <button
            title="Выйти"
            onClick={async () => {
              await call("logout", {});
              jump("home");
              await refresh();
            }}
          >
            <LogOut />
          </button>
        </footer>
      </aside>
      <main>
        <header>
          <button
            className="hamb"
            aria-label="Меню"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <b>
            {nav.find((a) => a[0] === p)?.[1] ||
              (
                {
                  notes: "Уведомления",
                  course: "Курс",
                  edit: "Редактор",
                  lesson: "Урок",
                  report: "Журнал",
                } as Data
              )[p]}
          </b>
          <span />
          <button
            title="Сменить тему"
            onClick={() => {
              localStorage.theme = dark ? "light" : "dark";
              theme(!dark);
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button title="Уведомления" onClick={() => jump("notes")}>
            <Bell />
            {!!unread.length && <i />}
          </button>
        </header>
        <article>
          {p === "home" && (
            <>
              <h1>Привет, {me.login}!</h1>
              {me.role === "student" && focus && (
                <>
                  <div className="hero">
                    <section>
                      <small>
                        {focus.joined ? "МОЁ ОБУЧЕНИЕ" : "НАЧАТЬ ОБУЧЕНИЕ"}　
                        /　 {focus.title}
                      </small>
                      <h2>{next(focus)?.title || focus.title}</h2>
                      <button
                        className="primary"
                        onClick={() =>
                          next(focus)
                            ? jump("lesson", focus.id, next(focus).id)
                            : jump("course", focus.id)
                        }
                      >
                        {next(focus) ? "Продолжить" : "Открыть курс"}
                        <ArrowRight />
                      </button>
                    </section>
                    <Art n={focus.id - 1} />
                  </div>
                  {mine.flatMap((x: Item) =>
                    x.lessons
                      .filter((l: Item) => l.start > Date.now() / 1000)
                      .map((l: Item) => (
                        <p key={l.id}>
                          {dt(l.start)} · {l.title}
                        </p>
                      )),
                  )}
                </>
              )}
              {me.role !== "student" && (
                <>
                  <div className="metrics">
                    {[
                      [managed.length, "Мои курсы", "studio"],
                      [
                        managed
                          .flatMap((x: Item) => x.lessons)
                          .filter((l: Item) => l.draft).length,
                        "Черновики",
                        "studio",
                      ],
                      [unread.length, "Непрочитанные", "notes"],
                    ].map(([n, t, k]) => (
                      <button key={t} onClick={() => jump(k)}>
                        <strong>{n}</strong>
                        {t}
                        <ChevronRight />
                      </button>
                    ))}
                  </div>
                  {me.role === "admin" && (
                    <>
                      <button onClick={() => jump("people")}>
                        <Search />
                        Найти пользователя
                      </button>
                      {proposals}
                    </>
                  )}
                </>
              )}
              <div className="heading">
                <h2>
                  {me.role === "student" ? "Каталог курсов" : "Мои курсы"}
                </h2>
                <button
                  className="plain"
                  onClick={() =>
                    jump(me.role === "student" ? "catalog" : "studio")
                  }
                >
                  Все курсы <ArrowRight />
                </button>
              </div>
              {grid(me.role === "student" ? courses.slice(0, 3) : managed)}
            </>
          )}
          {["catalog", "mine", "studio"].includes(p) && (
            <>
              <h1>{links.find((x) => x[0] === p)?.[1]}</h1>
              {find}
              {grid(
                (p === "mine"
                  ? mine
                  : p === "studio"
                    ? managed
                    : courses
                ).filter((x: Item) => matches(x.title + " " + x.description)),
              )}
              {p === "studio" && (
                <section className="box">
                  {courseForm}
                  {proposals}
                </section>
              )}
            </>
          )}

          {p === "people" && (
            <>
              <h1>Пользователи</h1>
              {proposals}
              {find}
              {people
                .filter((x: Item) => matches(x.login + " " + x.email))
                .map((x: Item) => (
                  <div className="line" key={x.id}>
                    <b>{x.login}</b>
                    {x.email}
                    <span>{roles[x.role]}</span>
                  </div>
                ))}
              <section className="box">
                <Form
                  submit={async (d) => {
                    let pw = await perform("manage/user", d);
                    alert("Временный пароль для " + d.login + " — " + pw);
                  }}
                >
                  <h3>Добавить пользователя</h3>
                  <input required name="login" placeholder="Логин" />
                  <input
                    required
                    type="email"
                    name="email"
                    placeholder="Email"
                  />
                  <select name="role">
                    {["student", "teacher", "admin"].map((k) => (
                      <option key={k} value={k}>
                        {roles[k]}
                      </option>
                    ))}
                  </select>
                  <button className="primary">Создать</button>
                </Form>
              </section>
            </>
          )}
          {p === "course" && c && (
            <>
              <button className="plain" onClick={() => jump("catalog")}>
                <ArrowLeft />
                Каталог
              </button>
              <h1>{c.title}</h1>
              <p>{c.description}</p>
              <p>
                Владелец · {name(c.owner)}　 Соавторы ·{" "}
                {c.authors.map(name).join(", ") || "—"}
              </p>
              <p>
                Участники · {c.count} / {c.limit || "∞"}　 Запись ·{" "}
                {dt(c.deadline)}
              </p>
              {!c.joined && (
                <button
                  className="primary"
                  disabled={
                    !!(
                      (c.limit && c.count >= c.limit) ||
                      (c.deadline && c.deadline < Date.now() / 1000)
                    )
                  }
                  onClick={() => act("join")}
                >
                  Записаться на курс <ArrowRight />
                </button>
              )}
              <h2>Программа</h2>
              {c.lessons.map((l: Item, j: number) => (
                <div className="line" key={l.id}>
                  <b>{String(j + 1).padStart(2, "0")}</b>
                  <div>
                    {l.title}
                    <p>
                      {l.start === null
                        ? "Черновик"
                        : l.start > Date.now() / 1000
                          ? "Откроется " + dt(l.start)
                          : l.progress?.done
                            ? "Зачтено"
                            : l.final
                              ? "Итоговая аттестация"
                              : "Урок"}
                      {l.draft && l.start !== null ? " · Есть правки" : ""}
                    </p>
                  </div>
                  {c.edit && (
                    <button onClick={() => jump("edit", id, l.id)}>
                      Изменить
                    </button>
                  )}
                  {l.progress ? (
                    <button onClick={() => jump("lesson", id, l.id)}>
                      Открыть <ChevronRight />
                    </button>
                  ) : (
                    <Lock />
                  )}
                </div>
              ))}
              {c.edit && (
                <>
                  <div className="row">
                    <button
                      onClick={async () => jump("edit", id, await act("new"))}
                    >
                      <Plus />
                      Урок
                    </button>
                    {!c.lessons.some((l: Item) => l.final) && (
                      <button
                        onClick={async () =>
                          jump("edit", id, await act("new", { final: true }))
                        }
                      >
                        Итоговый тест
                      </button>
                    )}
                    <button onClick={() => jump("report", id)}>
                      <ChartNoAxesColumn />
                      Журнал
                    </button>
                  </div>
                  <details className="box">
                    <summary>Условия записи</summary>
                    <Form
                      key={c.limit + "-" + c.deadline}
                      submit={(d) =>
                        perform(
                          "course/" + id + "/settings",
                          { limit: +d.limit, deadline: seconds(d.deadline) },
                          "Сохранено",
                        )
                      }
                    >
                      <label>
                        Мест (0 — без лимита)
                        <input
                          type="number"
                          min="0"
                          name="limit"
                          defaultValue={c.limit}
                        />
                      </label>
                      <label>
                        Конец записи · местное время
                        <input
                          type="datetime-local"
                          name="deadline"
                          defaultValue={local(c.deadline)}
                        />
                      </label>
                      <button>Сохранить</button>
                    </Form>
                  </details>
                </>
              )}
              {me.role === "admin" && (
                <Form submit={(d) => act("author", { uid: +d.uid })}>
                  <label>
                    Новый соавтор
                    <select name="uid" required>
                      <option value="">Выберите преподавателя</option>
                      {teachers
                        .filter(
                          (x: Item) =>
                            x.role === "teacher" &&
                            x.id !== c.owner &&
                            !c.authors.includes(x.id),
                        )
                        .map((x: Item) => (
                          <option key={x.id} value={x.id}>
                            {x.login}
                          </option>
                        ))}
                    </select>
                  </label>
                  <button>Добавить</button>
                </Form>
              )}
            </>
          )}
          {p === "report" && (
            <>
              {back}
              <Report id={id} />
            </>
          )}
          {p === "lesson" && c && (
            <>
              {back}
              <Learn {...{ lid, c, me, name, refresh }} />
            </>
          )}
          {p === "edit" && c && (
            <>
              {back}
              <Editor key={lid} {...{ lid, id, me, refresh }} />
            </>
          )}
          {p === "notes" && (
            <>
              <h1>Уведомления</h1>
              {!notes.length && <p>Новых событий пока нет.</p>}
              {notes.map((r: Item) => (
                <button
                  className="line"
                  key={r.id}
                  onClick={async () => {
                    await perform("manage/read", { id: r.id });
                    const a = r.data;
                    if (a.peer) jump("messages", r.cid, a.lid, a.peer);
                    else jump(r.cid ? "course" : "studio", r.cid);
                  }}
                >
                  {!r.data.read && <Bell />}
                  {r.data.text}
                  <span>{dt(r.data.at)}</span>
                </button>
              ))}
            </>
          )}
          {p === "messages" && (
            <>
              <h1>Сообщения</h1>
              {!dialogs.length && (
                <p>Задайте личный вопрос в уроке. Ответ появится здесь.</p>
              )}
              {dialogs.map((r) => (
                <button
                  key={key(r)}
                  className="line"
                  onClick={() => {
                    const other = r.uid === me.id ? r.data.to : r.uid;
                    jump("messages", r.cid, r.data.lid, other);
                    unread
                      .filter(
                        (m: Item) =>
                          m.data.peer === other && m.data.lid === r.data.lid,
                      )
                      .forEach((m: Item) =>
                        perform("manage/read", { id: m.id }),
                      );
                  }}
                >
                  <b>{name(r.uid === me.id ? r.data.to : r.uid)}</b>
                  {r.data.title}
                  <ChevronRight />
                </button>
              ))}
              {!!thread.length && (
                <section className="box">
                  <button
                    onClick={() => jump(c.edit ? "edit" : "lesson", id, lid)}
                  >
                    {thread[0].data.title}
                    <ArrowRight />
                  </button>
                  {thread.map((r: Item) => (
                    <p key={r.id}>
                      <b>
                        {name(r.uid)} · {dt(r.data.at)}
                      </b>
                      <br />
                      {r.data.text}
                    </p>
                  ))}
                  <Form submit={(d) => perform("reply/" + thread[0].id, d)}>
                    <textarea name="text" required placeholder="Личный ответ" />
                    <button className="primary">
                      <Send />
                      Ответить
                    </button>
                  </Form>
                </section>
              )}
            </>
          )}
        </article>
      </main>
    </>
  );
}
function Report({ id }: { id: number }) {
  const [list, set] = useState<Item[]>([]);
  useEffect(() => {
    call("course/" + id + "/report", {}).then(set);
  }, [id]);
  return (
    <>
      <h1>Журнал</h1>
      {!list.length && <p>Пока нет записавшихся.</p>}
      {list.map((x) => {
        const open = x.units.filter((l: Item) => l.available && !l.final);
        return (
          <details key={x.login} className="box">
            <summary>
              {x.login} · {open.filter((l: Item) => l.done).length} из{" "}
              {open.length}
            </summary>
            {x.units.map((l: Item, j: number) => (
              <section key={j}>
                <h3>
                  {l.final ? "Итог · " : ""}
                  {l.title}
                </h3>
                {!l.available
                  ? "Закрыто"
                  : (l.done ? "Зачтено" : "Не зачтено") +
                    (l.quiz
                      ? " · Попыток " +
                        l.history.length +
                        " · Лучший результат " +
                        l.best
                      : " · Без теста")}
                <p>
                  {Array.from(new Set(l.logs.map((a: Item) => a.name))).join(
                    " · ",
                  )}
                </p>
                {l.history.map((a: Item, k: number) => (
                  <p key={k}>
                    {dt(a.at)} · v{a.version} · {a.points}/{a.total}{" "}
                    {a.passed ? "✓" : ""}
                  </p>
                ))}
              </section>
            ))}
          </details>
        );
      })}
    </>
  );
}
function Material({ v, lid, preview = false }: Item) {
  const url = (f: number) =>
    api + "file/" + lid + "/" + f + (preview ? "?preview=true" : "");
  const tab = useRef(crypto.randomUUID());
  const sequence = useRef(0);
  const [status, set] = useState("");
  function tick(
    e: React.SyntheticEvent<HTMLVideoElement>,
    fid: number,
    action: string,
  ) {
    if (!preview)
      call("lesson/" + lid + "/video", {
        fid,
        pos: e.currentTarget.currentTime,
        tab: tab.current,
        seq: ++sequence.current,
        action,
      }).then(set);
  }
  return (
    <div className="prose">
      <h1>{v.title}</h1>
      <Markdown skipHtml components={{ img: ({ alt }) => <span>{alt}</span> }}>
        {v.body}
      </Markdown>
      {v.files.map((f: Item) =>
        f.type === "video" ? (
          <div key={f.id}>
            <video
              controls
              src={url(f.id)}
              onLoadedMetadata={(e) => {
                const pos = v.progress?.logs.find(
                  (r: Item) => r.video === f.id,
                )?.pos;
                if (pos && pos < f.duration - 1)
                  e.currentTarget.currentTime = pos;
              }}
              onPlay={(e) => tick(e, f.id, "play")}
              onPause={(e) => tick(e, f.id, "pause")}
              onSeeking={(e) => tick(e, f.id, "seek")}
              onEnded={(e) => tick(e, f.id, "ended")}
              onTimeUpdate={(e) => {
                const el = e.currentTarget;
                if (
                  !el.paused &&
                  Date.now() - Number(el.dataset.last || 0) > 3000
                ) {
                  el.dataset.last = String(Date.now());
                  tick(e, f.id, "tick");
                }
              }}
            />
            {status}
          </div>
        ) : (
          <p key={f.id}>
            <a href={url(f.id)}>
              <FileText /> {f.name}
            </a>
          </p>
        ),
      )}
    </div>
  );
}
function Learn({ lid, c, me, name, refresh }: Item) {
  const [v, set] = useState<Item>(),
    [comments, list] = useState<Item[]>([]),
    [answers, answer] = useState<Item[]>([]),
    [result, show] = useState<Item>();
  const act = (op: string, d: Data = {}) => call("lesson/" + lid + "/" + op, d);
  useEffect(() => {
    act("open").then(set);
    act("comments").then(list);
  }, [lid]);
  if (!v) return <p>Открываем урок…</p>;
  const teachers = [c.owner, ...c.authors].filter((i) => i !== me.id);
  return (
    <>
      <Material v={v} lid={lid} />
      <section className="box">
        <small>ПРОВЕРКА ЗНАНИЙ {v.progress.done ? " · ЗАЧТЕНО ✓" : ""}</small>
        {v.quiz?.questions.map((q: Item, n: number) => {
          const a = answers[n] || [];
          function put(x: Item) {
            const b = [...answers];
            b[n] = x;
            answer(b);
            show(null);
          }
          return (
            <div key={n} className="question">
              <h3>
                {n + 1}. {q.text}
              </h3>
              {q.type === "choice" && <p>Выберите все подходящие ответы.</p>}
              {q.image_id && (
                <img src={api + "file/" + lid + "/" + q.image_id} alt={q.alt} />
              )}
              {q.type === "short" ? (
                <input
                  placeholder="Одно или два слова"
                  onChange={(e) => put(e.target.value)}
                />
              ) : q.type === "match" ? (
                q.left.map((t: string, j: number) => (
                  <label key={j}>
                    {t}
                    <select
                      onChange={(e) => {
                        const b = [...a];
                        b[j] = e.target.value;
                        put(b);
                      }}
                    >
                      <option value="">Выберите пару</option>
                      {q.options.map((o: Item) => (
                        <option key={o.id} value={o.id}>
                          {o.text}
                        </option>
                      ))}
                    </select>
                  </label>
                ))
              ) : (
                q.options.map((o: Item) => (
                  <label className="option" key={o.id}>
                    <input
                      type="checkbox"
                      onChange={(e) =>
                        put(
                          e.target.checked
                            ? [...a, o.id]
                            : a.filter((i: string) => i !== o.id),
                        )
                      }
                    />
                    {o.text}
                  </label>
                ))
              )}
            </div>
          );
        })}
        <button
          className="primary"
          onClick={async () => {
            const p = await act("submit", { answers, version: v.version });
            set({ ...v, progress: p });
            show(p.history.at(-1));
            refresh();
          }}
        >
          <Check />
          {v.quiz ? "Проверить ответы" : "Отметить изученным"}
        </button>
        {result && (
          <h3 role="status">
            {result.passed ? "Урок зачтён" : "Попробуйте ещё раз"}{" "}
            {v.quiz && result.points + " / " + result.total}
          </h3>
        )}
      </section>
      {!!teachers.length && (
        <section className="box">
          <h2>Личный вопрос</h2>
          <Form
            submit={async (d) => {
              await act("ask", { ...d, to: +d.to });
              refresh();
              warn("Отправлено в личные сообщения");
            }}
          >
            <select name="to">
              {teachers.map((i) => (
                <option key={i} value={i}>
                  {name(i)}
                </option>
              ))}
            </select>
            <textarea required name="text" placeholder="Вопрос преподавателю" />
            <button>Отправить лично</button>
          </Form>
        </section>
      )}
      <h2>Обсуждение</h2>
      {comments.map((r, j) => (
        <p key={j}>
          <b>{r.login}</b> {r.text}
        </p>
      ))}
      <Form
        submit={async (d) => {
          await act("comment", d);
          list(await act("comments"));
        }}
      >
        <textarea required name="text" placeholder="Комментарий для группы" />
        <button>Опубликовать комментарий</button>
      </Form>
    </>
  );
}

function Editor({ lid, id, me, refresh }: Item) {
  const [v, set] = useState<Item>(),
    [files, put] = useState<Item[]>([]),
    [status, label] = useState(""),
    [conflict, conf] = useState(false),
    [preview, view] = useState(false),
    [imported, inspect] = useState<Item>();
  const rev = useRef(0),
    dirty = useRef(false),
    busy = useRef(false),
    latest = useRef<Item>(null);
  const key = "draft:" + me.id + ":" + lid;
  const act = (op: string, d: Data = {}) => call("lesson/" + lid + "/" + op, d);
  function change(d: Data) {
    const x = { ...latest.current, ...d };
    latest.current = x;
    set(x);
    dirty.current = true;
    label("Есть изменения");
    localStorage.setItem(key, JSON.stringify({ rev: rev.current, value: x }));
  }
  async function load(mode = "restore") {
    const r = await act("edit");
    rev.current = r.rev;
    put(r.files);
    conf(false);
    const cached = JSON.parse(localStorage.getItem(key) || "null");
    if (mode === "keep") {
      change(latest.current);
      return;
    }
    if (cached && mode === "restore") {
      change(cached.value);
      conf(cached.rev !== r.rev);
    } else {
      latest.current = r.value;
      set(r.value);
      dirty.current = false;
      localStorage.removeItem(key);
      label("Черновик сохранён");
    }
  }
  useEffect(() => {
    load();
  }, [lid]);
  async function persist(publish = false) {
    if (busy.current || conflict) return;
    busy.current = true;
    const value = latest.current;
    try {
      label("Сохранение…");
      rev.current = await act(publish ? "publish" : "save", {
        rev: rev.current,
        value,
      });
      if (latest.current === value) {
        dirty.current = false;
        localStorage.removeItem(key);
        label(publish ? "Опубликовано" : "Черновик сохранён");
        refresh();
      } else change(latest.current);
    } catch (e: any) {
      if (e.status === 409) conf(true);
      label(e.message);
      if (publish) warn(e.message);
    } finally {
      busy.current = false;
    }
  }
  useEffect(() => {
    const t = setInterval(() => {
      if (dirty.current) persist();
    }, 1300);
    return () => clearInterval(t);
  }, [v, conflict]);
  if (!v) return <p>Загрузка…</p>;
  const qs = v.quiz?.questions || [];
  function replace(questions: Item[]) {
    change({
      quiz: { version: 1, title: v.quiz?.title || v.title, questions },
    });
  }
  function download(json: Item) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(json, null, 2)]));
    a.download = "quiz.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  async function upload(f: File) {
    const d = new FormData();
    d.append("file", f);
    const r = await call("upload/" + id, d);
    put([...files, r]);
    change({ files: [...v.files, r.id] });
  }
  return (
    <>
      <div className="row">
        <b role="status">{status}</b>
        <button onClick={() => view(!preview)}>
          <Eye />
          {preview ? "К правкам" : "Предпросмотр"}
        </button>
        <button
          className="primary"
          disabled={conflict || status === "Сохранение…"}
          onClick={() => persist(true)}
        >
          Опубликовать
        </button>
      </div>
      {conflict && (
        <div className="box">
          Версии различаются. Что оставить?
          <button onClick={() => load("server")}>Серверный вариант</button>
          <button onClick={() => load("keep")}>Мои правки</button>
        </div>
      )}
      {preview ? (
        <>
          <Material v={{ ...v, files }} lid={lid} preview />
          {qs.map((q: Item, n: number) => (
            <p key={n}>
              {q.text} · {(q.options || q.pairs || [q.answer]).join(" / ")}
            </p>
          ))}
        </>
      ) : (
        <>
          <label>
            Название
            <input
              value={v.title}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
          <div className="row">
            <label>
              Порядок
              <input
                type="number"
                value={v.order}
                onChange={(e) => change({ order: +e.target.value })}
              />
            </label>
            <label>
              Открытие · местное время
              <input
                type="datetime-local"
                value={local(v.start)}
                onChange={(e) => change({ start: seconds(e.target.value) })}
              />
            </label>
          </div>
          <label>
            Текст · Markdown
            <textarea
              rows={12}
              value={v.body}
              onChange={(e) => change({ body: e.target.value })}
            />
          </label>
          <label>
            Материалы и картинки
            <input
              type="file"
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
            />
          </label>
          {files.map((f) => (
            <button
              key={f.id}
              onClick={() => {
                put(files.filter((x) => x !== f));
                change({ files: v.files.filter((x: number) => x !== f.id) });
              }}
            >
              {f.name}
              <X />
            </button>
          ))}
          <h2>Конструктор теста</h2>
          <div className="row">
            <button
              onClick={() =>
                download({
                  version: 1,
                  title: "Пример",
                  questions: [
                    { type: "short", text: "Язык курса", answer: "Python" },
                  ],
                })
              }
            >
              Шаблон JSON
            </button>
            {v.quiz && (
              <>
                <button onClick={() => download(v.quiz)}>Экспорт</button>
                <button onClick={() => change({ quiz: null })}>
                  Убрать тест
                </button>
              </>
            )}
          </div>
          <label>
            Импорт JSON
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  inspect(null);
                  const q = JSON.parse(await f.text());
                  await act("validate", q);
                  inspect(q);
                }
              }}
            />
          </label>
          {imported && (
            <div className="box">
              {imported.title}
              {imported.questions.map((q: Item, n: number) => (
                <p key={n}>{q.text || q.alt}</p>
              ))}
              <button
                onClick={() => {
                  change({ quiz: imported });
                  inspect(null);
                }}
              >
                Заменить тест
              </button>
            </div>
          )}
          {qs.map((q: Item, n: number) => {
            function update(d: Data) {
              replace(
                qs.map((o: Item, j: number) => (n === j ? { ...o, ...d } : o)),
              );
            }
            return (
              <section className="box" key={n}>
                <button
                  className="plain"
                  onClick={() =>
                    replace(qs.filter((_: Item, j: number) => j !== n))
                  }
                >
                  Убрать вопрос {n + 1} <X />
                </button>
                <input
                  placeholder="Текст вопроса"
                  value={q.text || ""}
                  onChange={(e) => update({ text: e.target.value })}
                />
                <select
                  value={q.image_id || ""}
                  onChange={(e) =>
                    update({ image_id: +e.target.value || undefined })
                  }
                >
                  <option value="">Без картинки</option>
                  {files
                    .filter((f) => f.type === "image")
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                </select>
                {q.image_id && (
                  <input
                    placeholder="Описание картинки"
                    value={q.alt || ""}
                    onChange={(e) => update({ alt: e.target.value })}
                  />
                )}
                {q.type === "short" ? (
                  <input
                    placeholder="Правильный ответ"
                    value={q.answer}
                    onChange={(e) => update({ answer: e.target.value })}
                  />
                ) : q.type === "match" ? (
                  <label>
                    Пары, по одной в строке · слева = справа
                    <textarea
                      value={q.pairs
                        .map((z: string[]) => z.join("="))
                        .join("\n")}
                      onChange={(e) =>
                        update({
                          pairs: e.target.value
                            .split("\n")
                            .map((l) => l.split("=")),
                        })
                      }
                    />
                  </label>
                ) : (
                  <>
                    <p>Отметьте верные варианты</p>
                    {q.options.map((o: string, j: number) => (
                      <div className="option" key={j}>
                        <input
                          type="checkbox"
                          checked={q.correct.includes(j)}
                          onChange={(e) =>
                            update({
                              correct: e.target.checked
                                ? [...q.correct, j]
                                : q.correct.filter((k: number) => k !== j),
                            })
                          }
                        />
                        <input
                          value={o}
                          onChange={(e) =>
                            update({
                              options: q.options.map((t: string, k: number) =>
                                j === k ? e.target.value : t,
                              ),
                            })
                          }
                        />
                      </div>
                    ))}
                    <button
                      onClick={() => update({ options: [...q.options, ""] })}
                    >
                      Добавить вариант
                    </button>
                  </>
                )}
              </section>
            );
          })}
          <div className="row">
            {["choice", "match", "short"].map((type, n) => (
              <button
                key={type}
                onClick={() =>
                  replace([
                    ...qs,
                    {
                      type,
                      text: "",
                      ...[
                        { options: ["", ""], correct: [] },
                        {
                          pairs: [
                            ["", ""],
                            ["", ""],
                          ],
                        },
                        { answer: "" },
                      ][n],
                    },
                  ])
                }
              >
                <Plus />
                {["Выбор", "Соответствие", "Короткий ответ"][n]}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
