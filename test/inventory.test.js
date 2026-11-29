var test = require('node:test');
var assert = require('node:assert');

var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

function ghee(stock, reserved) {
  return { id: 6, sku: 'DRY-001', name: 'A2 Gir Cow Ghee 500ml', hsn: '0405', price: 450, stock: stock, reserved: reserved };
}

function chilli(stock, reserved) {
  return { id: 11, sku: 'SPC-001', name: 'Byadgi Kashmiri Chilli Powder 500g', hsn: '0904', price: 220, stock: stock, reserved: reserved };
}

function lineItem(product, qty) {
  return { id: product.id, sku: product.sku, name: product.name, hsn: product.hsn, price: product.price, qty: qty };
}

function newDb(products) {
  return { products: products, orders: [], customers: [], nextOrderId: 1001 };
}

function placePending(db, items) {
  inventory.reserve(db.products, items);
  return orders.add(db, {
    customer: 'Suresh Deshmukh',
    paymentMode: 'cash',
    status: 'pending',
    items: items,
    subtotal: 0,
    discount: 0,
    tax: 0,
    total: 0
  });
}

test('check accepts qty 1 when exactly 1 is sellable', function () {
  var result = inventory.check([ghee(1, 0)], [{ id: 6, qty: 1 }]);
  assert.deepStrictEqual(result, { ok: true });
});

test('CURRENT BEHAVIOUR: check rejects qty 2 when 1 is sellable', function () {
  var result = inventory.check([ghee(1, 0)], [{ id: 6, qty: 2 }]);
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.msg, 'A2 Gir Cow Ghee 500ml is out of stock (1 sellable available)');
});

test('CURRENT BEHAVIOUR: check accepts qty 0 when 1 is sellable', function () {
  var result = inventory.check([ghee(1, 0)], [{ id: 6, qty: 0 }]);
  assert.deepStrictEqual(result, { ok: true });
});

test('check accepts qty 1 for stock 4 with 3 reserved', function () {
  var result = inventory.check([chilli(4, 3)], [{ id: 11, qty: 1 }]);
  assert.deepStrictEqual(result, { ok: true });
});

test('check accepts qty 1 when 2 are sellable', function () {
  var result = inventory.check([ghee(2, 0)], [{ id: 6, qty: 1 }]);
  assert.deepStrictEqual(result, { ok: true });
});

test('check rejects an unknown product', function () {
  var result = inventory.check([ghee(2, 0)], [{ id: 99, qty: 1 }]);
  assert.deepStrictEqual(result, { ok: false, msg: 'Unknown product 99' });
});

test('getSellableStock is stock minus reserved and never below zero', function () {
  assert.strictEqual(inventory.getSellableStock(ghee(1, 0)), 1);
  assert.strictEqual(inventory.getSellableStock(chilli(4, 3)), 1);
  assert.strictEqual(inventory.getSellableStock(chilli(2, 5)), 0);
});

test('reserve deducts the ordered qty from stock and leaves reserved alone', function () {
  var db = newDb([ghee(5, 0)]);
  inventory.reserve(db.products, [lineItem(db.products[0], 2)]);
  assert.strictEqual(db.products[0].stock, 3);
  assert.strictEqual(db.products[0].reserved, 0);
});

test('cancelling a pending order puts the stock back', function () {
  var db = newDb([ghee(5, 0)]);
  var order = placePending(db, [lineItem(db.products[0], 2)]);
  assert.strictEqual(db.products[0].stock, 3);

  var result = orders.cancel(db, order.id, 'changed mind');

  assert.strictEqual(result.ok, true);
  assert.strictEqual(order.status, 'cancelled');
  assert.strictEqual(db.products[0].stock, 5);
  assert.strictEqual(db.products[0].reserved, 0);
});

test('cancelling restores stock and does not touch reserved units held on the product', function () {
  var db = newDb([chilli(4, 3)]);
  var order = placePending(db, [lineItem(db.products[0], 1)]);
  assert.strictEqual(db.products[0].stock, 3);
  assert.strictEqual(db.products[0].reserved, 3);

  orders.cancel(db, order.id);

  assert.strictEqual(db.products[0].stock, 4);
  assert.strictEqual(db.products[0].reserved, 3);
});

test('CURRENT BEHAVIOUR: release looks up items by productId and lowers reserved, not stock', function () {
  var products = [chilli(4, 3)];
  inventory.release(products, [{ productId: 11, qty: 2 }]);
  assert.strictEqual(products[0].stock, 4);
  assert.strictEqual(products[0].reserved, 1);
});

test('CURRENT BEHAVIOUR: release ignores line items that only carry id', function () {
  var products = [chilli(4, 3)];
  inventory.release(products, [{ id: 11, qty: 2 }]);
  assert.strictEqual(products[0].stock, 4);
  assert.strictEqual(products[0].reserved, 3);
});

test('cancelling an already cancelled order is rejected', function () {
  var db = newDb([ghee(5, 0)]);
  var order = placePending(db, [lineItem(db.products[0], 1)]);
  orders.cancel(db, order.id);

  var second = orders.cancel(db, order.id);

  assert.deepStrictEqual(second, { ok: false, error: 'Order #' + order.id + ' is already cancelled' });
});

test('cancelling an unknown order is rejected', function () {
  var db = newDb([ghee(5, 0)]);
  assert.deepStrictEqual(orders.cancel(db, 9999), { ok: false, error: 'Order not found' });
});

test('check accepts exactly the remaining sellable quantity', function () {
  assert.deepStrictEqual(inventory.check([ghee(1, 0)], [{ id: 6, qty: 1 }]), { ok: true });
  assert.deepStrictEqual(inventory.check([chilli(4, 3)], [{ id: 11, qty: 1 }]), { ok: true });
  assert.deepStrictEqual(inventory.check([ghee(3, 0)], [{ id: 6, qty: 3 }]), { ok: true });
});

test('check still rejects more than the sellable quantity', function () {
  assert.strictEqual(inventory.check([ghee(1, 0)], [{ id: 6, qty: 2 }]).ok, false);
  assert.strictEqual(inventory.check([chilli(4, 3)], [{ id: 11, qty: 2 }]).ok, false);
  assert.strictEqual(inventory.check([ghee(0, 0)], [{ id: 6, qty: 1 }]).ok, false);
});

test('cancelling an order returns its items to stock exactly once', function () {
  var db = newDb([ghee(5, 0), chilli(4, 3)]);
  var order = placePending(db, [lineItem(db.products[0], 2), lineItem(db.products[1], 1)]);
  assert.strictEqual(db.products[0].stock, 3);
  assert.strictEqual(db.products[1].stock, 3);

  assert.strictEqual(orders.cancel(db, order.id).ok, true);
  assert.strictEqual(db.products[0].stock, 5);
  assert.strictEqual(db.products[1].stock, 4);
  assert.strictEqual(db.products[1].reserved, 3);

  assert.strictEqual(orders.cancel(db, order.id).ok, false);
  assert.strictEqual(db.products[0].stock, 5);
  assert.strictEqual(db.products[1].stock, 4);
});

test('the last sellable unit can be sold and then cancelled back into stock', function () {
  var db = newDb([ghee(1, 0)]);
  var items = [lineItem(db.products[0], 1)];
  assert.deepStrictEqual(inventory.check(db.products, items), { ok: true });

  var order = placePending(db, items);
  assert.strictEqual(inventory.getSellableStock(db.products[0]), 0);
  assert.strictEqual(inventory.check(db.products, items).ok, false);

  orders.cancel(db, order.id);
  assert.strictEqual(inventory.getSellableStock(db.products[0]), 1);
  assert.deepStrictEqual(inventory.check(db.products, items), { ok: true });
});

test('check counts repeated lines of the same product together', function () {
  var products = [ghee(3, 0)];
  assert.deepStrictEqual(inventory.check(products, [{ id: 6, qty: 1 }, { id: 6, qty: 2 }]), { ok: true });
  assert.strictEqual(inventory.check(products, [{ id: 6, qty: 2 }, { id: 6, qty: 2 }]).ok, false);
  assert.strictEqual(inventory.check([ghee(1, 0)], [{ id: 6, qty: 1 }, { id: 6, qty: 1 }]).ok, false);
});
