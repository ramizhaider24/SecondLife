from etl import devices, gcsurplus, opendb

HEADER = "SOLD_AMT,LOT_DESC,CLOSING_DT,LOT_ITEMS,ASSET_LOC_PROV,CUSTODIAN_EMAIL,SALES_PERSON_PHN\n"


def lot(price, title, items=""):
    return f'{price},"{title}",2025-03-01,"{items}",ON,someone@example.ca,613-555-0100\n'


def test_sales_keep_single_products_and_no_personal_data():
    text = HEADER + lot(200, "Dell Latitude 7390 Laptop") + lot(90, "Lot of iPhone 8") + \
        lot(5, "iPad Protective Case") + lot(300, "2 Dell Optiplex 7010") + \
        lot(400, "iPhone 12 64GB", "Quantity: 3(each)") + lot(20, "Nintendo Switch Ring Fit Adventure") + lot(50, "Office chair")
    rows = list(gcsurplus.rows(text))
    assert rows == [{"title": "Dell Latitude 7390 Laptop", "price": 200.0, "date": "2025-03-01", "region": "ON"}]


def test_business_models_carry_no_invented_specifications():
    product = gcsurplus.business_products([{"title": "DELL Optiplex 3050 Micro Computer"}])[0]
    assert product == {"id": "desktop-dell-optiplex-3050", "category": "DESKTOP", "brand": "Dell",
                       "model": "OptiPlex 3050", "identityOnly": True}


def test_infobox_storage_and_release_date():
    text = "{{Infobox\n| released = {{Start date and age|2020|10|23}}\n| storage = 64, 128, or 256 [[Gigabyte|GB]]\n}}"
    assert devices.storage_options(text) == [64, 128, 256]
    assert devices.release_date(text) == "2020-10-23"


def test_incomplete_or_contradictory_hardware_is_rejected():
    drive = {"opendb_id": "x", "storage_type": "SSD", "capacity": 1000, "interface": "PCIe 4.0 x4", "nvme": True,
             "metadata": {"name": "Acme Fast 2TB NVMe", "manufacturer": "Acme"}}
    assert opendb.convert("Storage", drive) is None
    drive["metadata"]["name"] = "Acme Fast 1TB NVMe"
    assert opendb.convert("Storage", drive)["iface"] == "NVME"
    board = {"opendb_id": "y", "form_factor": "Micro ATX", "metadata": {"name": "Acme B", "manufacturer": "Acme"}}
    assert opendb.convert("Motherboard", board) is None
