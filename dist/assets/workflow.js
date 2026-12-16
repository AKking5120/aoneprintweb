const items = document.querySelector('#work-items');
const add = document.querySelector('#add-work-item');
const template = document.querySelector('#work-item-template');
if (items && add && template) {
  function arrange() {
    const rows = [...items.querySelectorAll('.work-item')];
    for (const [i, row] of rows.entries()) {
      row.querySelector('legend').textContent = 'Item ' + (i + 1);
      row.querySelector('[data-remove]').hidden = rows.length < 2;
      const chosen = row.querySelector('select').selectedOptions[0]?.dataset;
      const section = chosen?.section;
      const extra = row.querySelector('[data-extra]');
      extra.hidden = !chosen?.question;
      extra.querySelector('label').firstChild.textContent = chosen?.question || 'Product-specific details';
      extra.querySelector('input').required = chosen?.required === 'yes';
      row.querySelector('[data-print]').hidden = section !== 'printing';
      row.querySelector('[data-decor]').hidden = section !== 'home-decor';
    }
    add.hidden = rows.length >= 5;
  }

  items.addEventListener('change', arrange);
  items.addEventListener('click', event => {
    const remove = event.target.closest('[data-remove]');
    if (remove) {
      remove.closest('.work-item').remove();
      arrange();
      (add.hidden ? items.querySelector('select') : add).focus();
    }
  });
  add.addEventListener('click', () => {
    const row = template.content.cloneNode(true);
    const product = row.querySelector('select');
    product.selectedIndex = 0;
    items.append(row);
    arrange();
    product.focus();
  });
  const fulfilment = document.querySelector('[name=fulfilment]');
  const delivery = document.querySelector('[data-delivery]');
  const updateDelivery = () => { delivery.hidden = fulfilment.value !== 'Delivery request'; };
  fulfilment.addEventListener('change', updateDelivery);
  arrange();
  updateDelivery();
}

for (const button of document.querySelectorAll('[data-print-page]')) {
  button.addEventListener('click', () => window.print());
}
for (const anchor of document.querySelectorAll('[data-wa-customer]')) {
  const message = anchor.closest('details').querySelector('textarea');
  const update = () => {
    const link = new URL(anchor.href);
    link.searchParams.set('text', message.value);
    anchor.href = link.href;
  };
  message.addEventListener('input', update);
}
if(['/quote/','/track/'].includes(location.pathname)){
  fetch('/api/metrics',{method:'POST',body:JSON.stringify({path:location.pathname}),headers:{'Content-Type':'application/json'}}).catch(()=>{});
}
