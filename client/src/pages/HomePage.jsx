import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';

export default function HomePage() {
  const navigate = useNavigate();
  const [subjects, setSubjects] = useState([]);

  useEffect(() => {
    let live = true;
    api('/dictionaries/subjects')
      .then((rows) => {
        if (live) setSubjects(rows || []);
      })
      .catch(() => {
        if (live) setSubjects([]);
      });
    return () => {
      live = false;
    };
  }, []);

  function onSubmit(event) {
    event.preventDefault();
    const subjectId = new FormData(event.target).get('subject_id');
    navigate(subjectId ? `/tutors?subject_id=${subjectId}` : '/tutors');
  }

  return (
    <section className="stack home">
      <header className="page-header">
        <h1>Найдите репетитора</h1>
        <p className="lead">
          Смотрите анкеты, свободные слоты и отзывы. Стоимость часа — ориентир преподавателя, платформа её не принимает.
        </p>
      </header>
      <form className="card stack home-search" onSubmit={onSubmit}>
        <span>Предмет</span>
        <div className="row">
          <select name="subject_id" defaultValue="" aria-label="Предмет">
            <option value="">Все предметы</option>
            {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
          <button type="submit" className="button primary">Открыть каталог</button>
        </div>
      </form>
      <ul className="link-grid">
        <li><Link to="/tutors">Каталог</Link></li>
        <li><Link to="/pages/about">О платформе</Link></li>
        <li><Link to="/pages/faq">Вопросы и ответы</Link></li>
        <li><Link to="/pages/rules">Правила</Link></li>
        <li><Link to="/pages/contacts">Контакты</Link></li>
      </ul>
    </section>
  );
}
