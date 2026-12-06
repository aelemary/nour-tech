const products = [
  { id: '11111111-1111-4111-8111-111111111111', type: 'laptop', title: 'Test Laptop & Studio', short_name: 'Studio 16', price: 35000, description: 'A laptop for work, study, and creative applications.', images: ['/hero-laptop-studio.webp', '/hero-hardware-studio.webp', '/hero-laptop-studio.webp'], warranty: 2, specs_raw: { cpu: 'Intel Core i7', ram: '16 GB', storage: '1 TB SSD' }, brands: { id: 'brand-one', name: 'Example' } },
  { id: '22222222-2222-4222-8222-222222222222', type: 'gpu', title: 'Test Graphics Card', short_name: 'GPU 16', price: 22000, description: 'Graphics card for desktop computers.', images: ['/hero-gpu-studio.webp'], warranty: 1, specs_raw: { gpu: 'Graphics 16 GB' }, brands: { id: 'brand-two', name: 'Graphics Brand' } },
  { id: '33333333-3333-4333-8333-333333333333', type: 'laptop', title: 'Ask for price laptop', price: null, images: [], specs_raw: {}, brands: null },
];
module.exports = { products };
