import { useState } from 'react';
import './ExtraServices.css';

const ExtraServices = ({ onUpdate, initialServices = {} }) => {
  const [services, setServices] = useState({
    extraBaggage: initialServices.extraBaggage || false,
    meal: initialServices.meal || 'standard',
    insurance: initialServices.insurance || false,
    lounge: initialServices.lounge || false,
    priorityBoarding: initialServices.priorityBoarding || false,
    wifi: initialServices.wifi || false
  });

  const servicePrices = {
    extraBaggage: 1500,
    specialMeal: 500,
    insurance: 800,
    lounge: 1200,
    priorityBoarding: 1000,
    wifi: 300
  };

  const handleServiceChange = (service, value) => {
    const newServices = { ...services, [service]: value };
    setServices(newServices);
    
    let total = 0;
    if (newServices.extraBaggage) total += servicePrices.extraBaggage;
    if (newServices.meal === 'special') total += servicePrices.specialMeal;
    if (newServices.insurance) total += servicePrices.insurance;
    if (newServices.lounge) total += servicePrices.lounge;
    if (newServices.priorityBoarding) total += servicePrices.priorityBoarding;
    if (newServices.wifi) total += servicePrices.wifi;
    
    onUpdate(newServices, total);
  };

  const calculateTotal = () => {
    let total = 0;
    if (services.extraBaggage) total += servicePrices.extraBaggage;
    if (services.meal === 'special') total += servicePrices.specialMeal;
    if (services.insurance) total += servicePrices.insurance;
    if (services.lounge) total += servicePrices.lounge;
    if (services.priorityBoarding) total += servicePrices.priorityBoarding;
    if (services.wifi) total += servicePrices.wifi;
    return total;
  };

  return (
    <div className="extra-services">
      <h3>Дополнительные услуги</h3>
      <p className="services-info">Выберите дополнительные опции для комфортного перелета</p>
      
      <div className="service-section">
        <h4>🧳 Багаж</h4>
        <div className="service-item">
          <div className="service-info">
            <strong>Стандартный багаж</strong>
            <span className="service-desc">1 место до 23 кг включено в стоимость</span>
          </div>
          <div className="service-price">Включено</div>
        </div>
        
        <div className="service-item">
          <div className="service-info">
            <strong>Дополнительный багаж</strong>
            <span className="service-desc">+1 место до 23 кг</span>
          </div>
          <div className="service-control">
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={services.extraBaggage}
                onChange={(e) => handleServiceChange('extraBaggage', e.target.checked)}
              />
              <span className="toggle-slider"></span>
            </label>
            <span className="service-price">{servicePrices.extraBaggage} ₽</span>
          </div>
        </div>
      </div>
      
      <div className="service-section">
        <h4>🍽️ Питание</h4>
        <div className="service-item">
          <div className="service-info">
            <strong>Стандартное питание</strong>
            <span className="service-desc">Включено в стоимость билета</span>
          </div>
          <div className="service-control">
            <input
              type="radio"
              name="meal"
              checked={services.meal === 'standard'}
              onChange={() => handleServiceChange('meal', 'standard')}
            />
            <span className="service-price">Бесплатно</span>
          </div>
        </div>
        
        <div className="service-item">
          <div className="service-info">
            <strong>Специальное питание</strong>
            <span className="service-desc">Вегетарианское, детское, диетическое, халяль</span>
          </div>
          <div className="service-control">
            <input
              type="radio"
              name="meal"
              checked={services.meal === 'special'}
              onChange={() => handleServiceChange('meal', 'special')}
            />
            <span className="service-price">{servicePrices.specialMeal} ₽</span>
          </div>
        </div>
      </div>
      
      <div className="service-section">
        <h4>🛡️ Страхование</h4>
        <div className="service-item">
          <div className="service-info">
            <strong>Страхование поездки</strong>
            <span className="service-desc">Медицинская страховка на время полета (до 500 000 ₽)</span>
          </div>
          <div className="service-control">
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={services.insurance}
                onChange={(e) => handleServiceChange('insurance', e.target.checked)}
              />
              <span className="toggle-slider"></span>
            </label>
            <span className="service-price">{servicePrices.insurance} ₽</span>
          </div>
        </div>
      </div>
      
      <div className="service-section">
        <h4>✨ Комфорт и удобства</h4>
        
        <div className="service-item">
          <div className="service-info">
            <strong>Бизнес-зал ожидания</strong>
            <span className="service-desc">Комфортное ожидание, напитки, закуски, Wi-Fi</span>
          </div>
          <div className="service-control">
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={services.lounge}
                onChange={(e) => handleServiceChange('lounge', e.target.checked)}
              />
              <span className="toggle-slider"></span>
            </label>
            <span className="service-price">{servicePrices.lounge} ₽</span>
          </div>
        </div>
        
        <div className="service-item">
          <div className="service-info">
            <strong>Приоритетная посадка</strong>
            <span className="service-desc">Посадка на борт вне очереди</span>
          </div>
          <div className="service-control">
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={services.priorityBoarding}
                onChange={(e) => handleServiceChange('priorityBoarding', e.target.checked)}
              />
              <span className="toggle-slider"></span>
            </label>
            <span className="service-price">{servicePrices.priorityBoarding} ₽</span>
          </div>
        </div>
        
        <div className="service-item">
          <div className="service-info">
            <strong>Wi-Fi на борту</strong>
            <span className="service-desc">Высокоскоростной интернет на время полета</span>
          </div>
          <div className="service-control">
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={services.wifi}
                onChange={(e) => handleServiceChange('wifi', e.target.checked)}
              />
              <span className="toggle-slider"></span>
            </label>
            <span className="service-price">{servicePrices.wifi} ₽</span>
          </div>
        </div>
      </div>
      
      <div className="services-total">
        <div className="total-row">
          <span>Итого за дополнительные услуги:</span>
          <span className="total-price">{calculateTotal()} ₽</span>
        </div>
        <p className="total-note">* Оплата производится вместе с билетом</p>
      </div>
    </div>
  );
};

export default ExtraServices;