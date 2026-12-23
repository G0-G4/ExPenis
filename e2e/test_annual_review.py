from pathlib import Path
from urllib.parse import urlsplit

import httpx
from playwright.sync_api import Page, Route, expect

from e2e.helpers import API_BASE_URL, PASSWORD, unique_username

REVIEW_PATH = "/itogi/2026/"
REVIEW_FILES = Path(__file__).resolve().parents[1] / "demos" / "itogi-2026"


def seed_account(username: str, amount: int, description: str) -> None:
    with httpx.Client(base_url=API_BASE_URL) as api:
        response = api.post("/api/register", json={"username": username, "password": PASSWORD})
        response.raise_for_status()
        api.headers["Authorization"] = "Bearer " + response.json()["access_token"]

        account = api.post(
            "/api/accounts/account",
            json={"name": "Основной счёт", "amount": 0, "currency_code": "RUB"},
        )
        account.raise_for_status()
        category = api.post("/api/categories", json={"name": "Кафе", "type": "expense"})
        category.raise_for_status()
        for when, value in (("2026-01-03T12:00:00", amount), ("2025-12-31T12:00:00", 99000)):
            transaction = api.post("/api/transactions", json={
                "account_id": account.json()["id"],
                "category_id": category.json()["id"],
                "amount": value,
                "description": description,
                "created_at": when,
            })
            transaction.raise_for_status()


def serve_review_file(route: Route) -> None:
    file_name = urlsplit(route.request.url).path.removeprefix(REVIEW_PATH) or "index.html"
    if file_name not in {"index.html", "review.js", "style.css", "measure.webp"}:
        route.fulfill(status=404)
        return
    route.fulfill(path=REVIEW_FILES / file_name, headers={
        "Content-Security-Policy": (
            "default-src 'self'; base-uri 'none'; form-action 'none'; "
            "frame-ancestors 'none'; object-src 'none'"
        ),
    })


def sign_in(page: Page, username: str, password: str = PASSWORD) -> None:
    page.get_by_label("Логин", exact=True).fill(username)
    page.get_by_label("Пароль", exact=True).fill(password)
    page.get_by_role("button", name="Войти", exact=True).click()


def test_annual_review_shows_only_the_current_accounts_transactions(page: Page) -> None:
    first = unique_username("e2e-review-a")
    second = unique_username("e2e-review-b")
    seed_account(first, 12000, "Первая запись")
    seed_account(second, 7000, "Вторая запись")

    # The static files use the exact same origin as the real test API.
    page.route(f"{API_BASE_URL}{REVIEW_PATH}**", serve_review_file)
    page.goto(f"{API_BASE_URL}{REVIEW_PATH}")
    expect(page.locator(".facts")).to_have_count(0)
    sign_in(page, first, "incorrect-password")
    expect(page.get_by_text("Проверь логин и пароль.")).to_be_visible()

    sign_in(page, first)
    expect(page.locator("#year-expense")).to_have_text("12 000 ₽")
    expect(page.locator("#year-operations")).to_have_text("1")
    expect(page.locator("#largest-description")).to_have_text("Первая запись")
    expect(page.locator(".bar.expense").first).to_be_visible()
    assert page.locator(".bar.expense").first.evaluate(
        "(bar) => getComputedStyle(bar, '::after').backgroundImage.includes('radial-gradient')",
    )

    page.get_by_role("button", name="Выйти", exact=True).click()
    expect(page.locator("#year-expense")).to_have_count(0)
    expect(page.get_by_text("Первая запись")).to_have_count(0)

    sign_in(page, second)
    expect(page.locator("#year-expense")).to_have_text("7 000 ₽")
    expect(page.locator("#largest-description")).to_have_text("Вторая запись")
    expect(page.get_by_text("Первая запись")).to_have_count(0)
    page.get_by_role("button", name="Февраль.", exact=False).click()
    expect(page.locator("#month-expense")).to_have_text("0 ₽")
    expect(page.get_by_text("За месяц нет записанных расходов.")).to_be_visible()
