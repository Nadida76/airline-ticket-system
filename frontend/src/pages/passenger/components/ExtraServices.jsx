import { useMemo, useState } from 'react';
import './ExtraServices.css';

const ExtraServices = ({ onUpdate, initialServices = {} }) => {
  const [services, setServices] = useState({
    extraBaggage: initialServices.extraBaggage || false,
    meal: initialServices.meal || 'standard',
    insurance: initialServices.insurance || false,
    lounge: initialServices.lounge || false,
    priorityBoarding: initialServices.priorityBoarding || false,
  });

  const prices = {
    extraBaggage: 1500,
    specialMeal: 500,
    insurance: 800,
    lounge: 1200,
    priorityBoarding: 1000,
  };

  const total = useMemo(() => {
    let amount = 0;
    if (services.extraBaggage) amount += prices.extraBaggage;
    if (services.meal === 'special') amount += prices.specialMeal;
    if (services.insurance) amount += prices.insurance;
    if (services.lounge) amount += prices.lounge;
    if (services.priorityBoarding) amount += prices.priorityBoarding;
    return amount;
  }, [services]);

  const updateService = (key, value) => {
    const next = { ...services, [key]: value };
    setServices(next);

    let amount = 0;
    if (next.extraBaggage) amount += prices.extraBaggage;
    if (next.meal === 'special') amount += prices.specialMeal;
    if (next.insurance) amount += prices.insurance;
    if (next.lounge) amount += prices.lounge;
    if (next.priorityBoarding) amount += prices.priorityBoarding;

    onUpdate?.(next, amount);
  };

  const items = [
    {
      title: 'Дополнительный багаж',
      desc: 'Ещё одно место багажа до 23 кг.',
      key: 'extraBaggage',
      type: 'toggle',
      price: prices.extraBaggage,
    },
    {
      title: 'Страхование поездки',
      desc: 'Медицинская и дорожная защита на время перелёта.',
      key: 'insurance',
      type: 'toggle',
      price: prices.insurance,
    },
    {
      title: 'Бизнес-зал ожидания',
      desc: 'Доступ в lounge-зону перед вылетом.',
      key: 'lounge',
      type: 'toggle',
      price: prices.lounge,
    },
    {
      title: 'Приоритетная посадка',
      desc: 'Посадка на борт вне общей очереди.',
      key: 'priorityBoarding',
      type: 'toggle',
      price: prices.priorityBoarding,
    },
  ];

  return (
    <div className="extra-services">
      <div className="extra-services__header">
        <div>
          <h3>Дополнительные услуги</h3>
          <p>Выберите сервисы для более комфортного перелёта.</p>
        </div>
      </div>

      <div className="meal-block">
        <div className="service-card">
          <div className="service-card__info">
            <strong>Стандартное питание</strong>
            <span>Включено в стоимость билета.</span>
          </div>
          <label className="radio-option">
            <input type="radio" name="meal" checked={services.meal === 'standard'} onChange={() => updateService('meal', 'standard')} />
            <span>Бесплатно</span>
          </label>
        </div>

        <div className="service-card">
          <div className="service-card__info">
            <strong>Специальное питание</strong>
            <span>Вегетарианское, детское или диетическое меню.</span>
          </div>
          <label className="radio-option">
            <input type="radio" name="meal" checked={services.meal === 'special'} onChange={() => updateService('meal', 'special')} />
            <span>{prices.specialMeal} ₽</span>
          </label>
        </div>
      </div>

      <div className="service-list">
        {items.map((item) => (
          <div className="service-card" key={item.key}>
            <div className="service-card__info">
              <strong>{item.title}</strong>
              <span>{item.desc}</span>
            </div>
            <div className="service-card__controls">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={services[item.key]}
                  onChange={(e) => updateService(item.key, e.target.checked)}
                />
                <span className="toggle__track"></span>
              </label>
              <strong className="service-price">{item.price} ₽</strong>
            </div>
          </div>
        ))}
      </div>

      <div className="extra-services__total">
        <span>Итого за услуги</span>
        <strong>{total} ₽</strong>
      </div>
    </div>
  );
};

export default ExtraServices;
