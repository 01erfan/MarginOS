from decimal import Decimal as D


def login(client, label):
    response = client.post('/api/auth/register', json={'email': f'{label}@example.org', 'password': 'example-pass-123', 'business_name': label})
    return {'Authorization': 'Bearer ' + response.json()['access_token']}


def test_credit_trade_cashflow_reports_and_tenant_isolation(client):
    owner = login(client, 'shop')
    outsider = login(client, 'other')

    def add(route, **data):
        response = client.post('/api/' + route, headers=owner, json=data)
        assert response.status_code == 201, response.text
        return response.json()

    customer = add('contacts/customer', name='Customer')['id']
    supplier = add('contacts/supplier', name='Supplier')['id']
    p = add('products', name='Cable', quantity='2', cost='100')['id']
    add('accounting/cash', kind='capital', amount='500', description='Opening cash')
    add('purchases', product_id=p, quantity='2', unit_cost='120', payment_method='credit', contact_id=supplier)
    sale = add('sales', product_id=p, quantity='1', sale_price='155', discount='5', payment_method='credit', contact_id=customer)
    assert D(sale['historical_profit']) == 40
    add('accounting/cash', kind='receipt', contact_id=customer, amount='100', description='Part receipt')
    add('accounting/cash', kind='payment', contact_id=supplier, amount='200', description='Part payment')
    add('accounting/cash', kind='expense', amount='10', description='Delivery')
    for endpoint, payload in [('accounting/cash', {'kind': 'receipt', 'amount': '51', 'contact_id': customer, 'description': 'Too much'}),
                              ('sales', {'product_id': p, 'quantity': 1, 'sale_price': '50', 'payment_method': 'credit', 'contact_id': supplier})]:
        assert client.post('/api/'+endpoint, json=payload, headers=owner).status_code == 422
    report = client.get('/api/accounting/summary', headers=owner).json()
    expected = {'cash': 390, 'receivables': 50, 'inventory': 330, 'payables': 40, 'revenue': 150,
                'cogs': 110, 'expenses': 10, 'profit': 30, 'equity': 730, 'assets': 770}
    assert {k: D(report[k]) for k in expected} == expected
    assert report['balanced']
    history = client.get('/api/accounting/journals', headers=owner).json()
    assert len(history) == 7
    assert all(sum(D(line['debit'])-D(line['credit']) for line in j['lines']) == 0 for j in history)
    assert client.get('/api/accounting/journals', headers=outsider).json() == []
    assert client.get('/api/accounting/summary', headers=outsider).json()['parties'] == []
    assert client.get('/api/accounting/summary').status_code == 401
    assert client.delete(f'/api/products/{p}', headers=owner).status_code == 409
    assert client.patch(f'/api/products/{p}', headers=owner, json={'cost':'17'}).status_code == 409


def test_rounding_across_skus_reconciles_report_and_inventory(client):
    h = login(client, 'fractional')
    def write(route, data):
        r = client.post('/api/'+route, headers=h, json=data)
        assert r.status_code == 201, r.text
        return r.json()
    for name in ['A','B']:
        p = write('products', {'name':name,'quantity':'0.5','cost':'0.01'})
    for route, data in [('purchases', {'product_id':p['id'],'quantity':'0.002','unit_cost':'7.99'}),
                        ('sales', {'product_id':p['id'],'quantity':'0.499','sale_price':'20.99'})]:
        write(route, data)
        summary = client.get('/api/accounting/summary', headers=h).json()
        assert D(summary['inventory']) == D(client.get('/api/dashboard', headers=h).json()['inventory_value'])
        assert summary['balanced']
