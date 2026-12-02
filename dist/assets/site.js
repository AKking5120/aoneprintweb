const search = document.querySelector('#catalog-search');
if (search) {
  const filter = document.querySelector('#category-filter');
  const groups = [...document.querySelectorAll('[data-group]')];
  const update = () => {
    const terms = search.value.toLowerCase().trim().split(/\s+/);
    let count = 0;
    for (const group of groups) {
      let visible = 0;
      for (const card of group.querySelectorAll('[data-search]')) {
        card.hidden = Boolean(filter.value && filter.value !== group.dataset.group) ||
          !terms.every(term => card.dataset.search.includes(term));
        if (!card.hidden) visible++;
      }
      group.hidden = visible === 0;
      count += visible;
    }
    document.querySelector('#results').textContent = count ? `${count} products` : 'No matching products. Try a different search or category.';
  };
  search.addEventListener('input', update);
  filter.addEventListener('change', update);
  update();
}

const form = document.querySelector('#quote-form');
if (form) {
  const product = form.elements.product;
  const requested = new URLSearchParams(location.search).get('product');
  if ([...product.options].some(option => option.value === requested)) product.value = requested;
  const update = () => {
    const type = product.selectedOptions[0]?.dataset.type;
    for (const fields of form.querySelectorAll('[data-type]')) {
      fields.hidden = fields.dataset.type !== type;
      fields.disabled = fields.hidden;
    }
  };
  product.addEventListener('change', update);
  update();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = new FormData(form);
    const status = document.querySelector('#quote-status');
    if (event.submitter?.value !== 'email') {
      const buttons = [...form.querySelectorAll('button[type=submit]')];
      buttons.forEach(button => { button.disabled = true; });
      status.textContent = 'Sending your request…';
      try {
        const response = await fetch('/api/quotes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.fromEntries(data))
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        status.textContent = `Quote request sent. Reference ${result.reference}.`;
        form.reset();
        update();
        document.querySelector('#draft').hidden = true;
      } catch (error) {
        status.textContent = 'Could not send the request. Try again or use the email draft.';
      } finally {
        buttons.forEach(button => { button.disabled = false; });
      }
      return;
    }
    const lines = [];
    for (const [name, value] of data) {
      if (value.trim()) lines.push(`${name === 'product' ? 'Product' : name}: ${value.trim()}`);
    }
    const subject = encodeURIComponent(`Quote request – ${product.value}`);
    const body = encodeURIComponent(`Hello Aone Prints,\n\nI'd like a quote for the following project.\n\n${lines.join('\n')}\n\nThank you.`);
    const draft = document.querySelector('#draft');
    draft.href = `mailto:aoneprints1810@gmail.com?subject=${subject}&body=${body}`;
    draft.hidden = false;
    document.querySelector('#quote-status').textContent = 'Your draft is ready. Send it from your email app.';
    draft.click();
  });
}

const whatsapp = window.aoneConfig?.whatsappNumber;
if (/^[1-9]\d{7,14}$/.test(whatsapp || '')) {
  for (const link of document.querySelectorAll('[data-whatsapp]')) {
    link.href = `https://wa.me/${whatsapp}`;
    link.hidden = false;
  }
}

const preview = document.querySelector('#photo-preview');
if (preview) {
  const large = preview.querySelector('img');
  document.querySelector('.product-photo').addEventListener('click', event => {
    const thumb = event.currentTarget.querySelector('img');
    large.src = thumb.src;
    large.alt = thumb.alt;
    preview.showModal();
  });
}

const motion = window.matchMedia?.('(prefers-reduced-motion: no-preference)');
if (motion?.matches && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.classList.add('reveal-visible');
      observer.unobserve(target);
    }
  }, { threshold: 0.12 });
  for (const element of document.querySelectorAll('[data-reveal]')) {
    if (element.getBoundingClientRect().top >= window.innerHeight) {
      element.classList.add('reveal-pending');
      observer.observe(element);
    }
  }
}
