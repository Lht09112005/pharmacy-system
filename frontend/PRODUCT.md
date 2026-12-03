# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Three distinct pharmacy staff roles operating in a single-store GPP retail pharmacy (Nhà thuốc Tâm Đức):
1. **Dược sĩ bán thuốc (`BAN_THUOC`)**: Works at the retail counter under time pressure. Searches medicines, prescribes directly at the counter or attaches an existing prescription for Rx medicines, dispenses stock using automatic FEFO batch allocation, and completes sales.
2. **Dược sĩ kho (`QUAN_LY_KHO`)**: Manages medicine inventory, receives goods from pharmaceutical suppliers into specific lot/expiry batches, monitors low-stock and near-expiry ($\le 60$ days) alerts, and conducts physical stocktakes.
3. **Quản lý nhà thuốc (`QUAN_LY`)**: Oversees pharmacy operations, manages medicine catalog & pricing, reviews and approves stocktake adjustments, manages staff accounts & RBAC roles, and analyzes revenue and inventory reports.

## Product Purpose

Provide a fast, zero-clutter, high-precision clinical pharmacy operations workspace (Operate mode) aligned with Vietnamese GPP retail workflows and KiotViet operational patterns, strictly scoped to a single-store capstone architecture (17 relational tables, FEFO lot allocation, optimistic locking on stocktakes).

## Positioning

A focused, calm, high-craft clinical ERP and POS interface that eliminates enterprise bloat, developer jargon, and visual clutter so pharmacy staff can complete daily tasks with speed and confidence.

## Operating Context

Used on desktop and laptop screens at the pharmacy counter and back-office warehouse under bright indoor lighting. Every screen is an **Operate** surface: scanability, tabular alignment, clear hierarchy, keyboard efficiency (`F2` search, `F9` checkout), and restrained color outrank decorative chrome.

## Capabilities and Constraints

- Single-pharmacy scope: no multi-branch selectors, no customer/supplier debt ledgers, no online e-commerce portal, no barcode hardware dependency.
- Direct pharmacist prescribing: prescriptions created or updated by `BAN_THUOC` are immediately active for sale without waiting for manager or warehouse approval.
- Automatic FEFO batch allocation on sale confirmation (`HOAN_TAT`), excluding expired batches and zero-stock batches.
- Stocktake workflow (`NHAP` -> `CHO_DUYET` -> `DA_DUYET` / `KIEM_TRA_LAI`) with batch version optimistic concurrency control.

## Brand Commitments

Three-word personality: **clinical, calm, precise**.

Avoid:
- Screaming full-saturation header bars or baby-blue table headers on every screen.
- Nested cards inside cards, thick colored side-stripe borders (`border-l-4`), or decorative eyebrows above headings.
- Developer database annotations (`HOA_DON`, `BR01`, `D16`, `so_lo`) exposed in user-facing labels.
- Fabricated comparison metrics (`+12.4% vs yesterday`) not backed by real database records.

## Product Principles

1. **Distill to essence.** Every control, column, and label must earn its place in the pharmacist's workflow.
2. **Quiet hierarchy.** Let warm/cool tinted slate neutrals carry 90% of the surface; reserve cobalt blue and semantic status colors for primary actions and real alerts.
3. **Tabular precision.** All currency, stock quantities, batch numbers, and dates use `tabular-nums` and consistent right/left alignment.
4. **Zero nested cards.** Use spacing, hairline dividers, and clean surface contrast instead of boxes inside boxes.
