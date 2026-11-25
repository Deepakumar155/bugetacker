"""Idempotent baseline seeding script and helpers for global lookups, plans, master data, and workflows."""

from decimal import Decimal
import logging
from pathlib import Path
import sys
from typing import Dict, Optional, Tuple
import uuid
from uuid import UUID

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from sqlalchemy import or_
from sqlalchemy.orm import Session

from core.database import SessionLocal
from models.master_data import MasterDataOption
from models.plan import Plan
from models.project import (
    ProjectMethodology,
    ProjectPriority,
    ProjectStatus,
    ProjectType,
)
from models.workflow import Workflow, WorkflowState, WorkflowTransition

logger = logging.getLogger(__name__)

# 1. Project Lookups
DEFAULT_PROJECT_LOOKUPS: Tuple[Tuple[type, Tuple[str, ...]], ...] = (
    (ProjectMethodology, ("Agile (epics/sprints)", "Waterfall (phases/milestones)")),
    (ProjectStatus, ("Not started", "In progress", "On hold", "Completed", "Cancelled")),
    (ProjectPriority, ("Low", "Medium", "High", "Critical")),
    (ProjectType, ("Internal", "Client Project", "Maintenance", "R&D")),
)

# 2. Subscription Plans
DEFAULT_PLANS = (
    {
        "name": "Free",
        "code": "free",
        "description": "Free starter plan for small teams",
        "price_per_employee": Decimal("0"),
        "base_price_monthly": Decimal("0"),
        "base_price_yearly": Decimal("0"),
        "max_employees": 5,
        "max_admins": 1,
        "trial_days": 0,
        "display_order": 1,
        "is_popular": False,
        "is_custom": False,
        "modules": ["people", "issues"],
    },
    {
        "name": "Starter",
        "code": "starter",
        "description": "Great for growing agile teams",
        "price_per_employee": Decimal("50"),
        "base_price_monthly": Decimal("99"),
        "base_price_yearly": Decimal("999"),
        "max_employees": 20,
        "max_admins": 2,
        "trial_days": 3,
        "display_order": 2,
        "is_popular": True,
        "is_custom": False,
        "modules": ["people", "issues", "test_management"],
    },
    {
        "name": "Business",
        "code": "business",
        "description": "Comprehensive suite for scaling organizations",
        "price_per_employee": Decimal("99"),
        "base_price_monthly": Decimal("999"),
        "base_price_yearly": Decimal("9999"),
        "max_employees": 100,
        "max_admins": 3,
        "trial_days": 0,
        "display_order": 3,
        "is_popular": False,
        "is_custom": False,
        "modules": ["people", "issues", "test_management", "time_tracking"],
    },
    {
        "name": "Enterprise",
        "code": "enterprise",
        "description": "Full suite with custom SLAs and advanced security",
        "price_per_employee": Decimal("149"),
        "base_price_monthly": Decimal("4999"),
        "base_price_yearly": Decimal("49999"),
        "max_employees": 1000,
        "max_admins": 10,
        "trial_days": 0,
        "display_order": 4,
        "is_popular": False,
        "is_custom": True,
        "modules": ["people", "issues", "test_management", "time_tracking", "workflows"],
    },
    {
        "name": "Growth",
        "code": "growth",
        "description": "Optimized for high velocity tech companies",
        "price_per_employee": Decimal("75"),
        "base_price_monthly": Decimal("299"),
        "base_price_yearly": Decimal("2999"),
        "max_employees": 250,
        "max_admins": 5,
        "trial_days": 7,
        "display_order": 5,
        "is_popular": False,
        "is_custom": False,
        "modules": ["people", "issues", "test_management"],
    },
)

# 3. Global Master Data Options (20 rows across 5 categories)
DEFAULT_MASTER_DATA: Dict[str, Tuple[Tuple[str, str, str, int], ...]] = {
    "ISSUE_TYPE": (
        ("TASK", "Task", "#3B82F6", 10),
        ("BUG", "Bug", "#EF4444", 20),
        ("STORY", "User Story", "#10B981", 30),
        ("EPIC", "Epic", "#8B5CF6", 40),
    ),
    "PRIORITY": (
        ("LOW", "Low", "#10B981", 10),
        ("MEDIUM", "Medium", "#F59E0B", 20),
        ("HIGH", "High", "#EF4444", 30),
        ("CRITICAL", "Critical", "#7F1D1D", 40),
    ),
    "SEVERITY": (
        ("LOW", "Low", "#10B981", 10),
        ("MEDIUM", "Medium", "#F59E0B", 20),
        ("HIGH", "High", "#EF4444", 30),
        ("CRITICAL", "Critical", "#DC2626", 40),
        ("BLOCKER", "Blocker", "#7F1D1D", 50),
    ),
    "TEST_STATUS": (
        ("PASSED", "Passed", "#10B981", 10),
        ("FAILED", "Failed", "#EF4444", 20),
        ("BLOCKED", "Blocked", "#F59E0B", 30),
        ("SKIPPED", "Skipped", "#6B7280", 40),
        ("UNTESTED", "Untested", "#9CA3AF", 50),
    ),
    "EXECUTION_TYPE": (
        ("MANUAL", "Manual", "#3B82F6", 10),
        ("AUTOMATED", "Automated", "#8B5CF6", 20),
    ),
}

# 4. Default Global Workflows (4 entity types with states + transitions)
DEFAULT_WORKFLOWS = (
    {
        "entity_type": "ISSUE",
        "name": "Standard Issue Workflow",
        "description": "Default system lifecycle for general issues and tasks",
        "states": (
            ("To Do", "OPEN", "#6B7280", True, False, 1),
            ("In Progress", "IN_PROGRESS", "#3B82F6", False, False, 2),
            ("Under Review", "UNDER_REVIEW", "#F59E0B", False, False, 3),
            ("Completed", "RESOLVED", "#10B981", False, False, 4),
            ("Closed", "CLOSED", "#374151", False, True, 5),
        ),
        "transitions": (
            ("To Do", "In Progress", "Start Progress"),
            ("In Progress", "Under Review", "Submit for Review"),
            ("Under Review", "Completed", "Complete Task"),
            ("Under Review", "In Progress", "Request Changes"),
            ("Completed", "Closed", "Close Issue"),
            ("Closed", "To Do", "Reopen Issue"),
        ),
    },
    {
        "entity_type": "BUG",
        "name": "Standard Bug Workflow",
        "description": "Default system lifecycle for defect and bug tracking",
        "states": (
            ("New", "OPEN", "#EF4444", True, False, 1),
            ("Triaged", "OPEN", "#F97316", False, False, 2),
            ("In Development", "IN_PROGRESS", "#3B82F6", False, False, 3),
            ("Ready for QA", "UNDER_REVIEW", "#8B5CF6", False, False, 4),
            ("Verified", "RESOLVED", "#10B981", False, False, 5),
            ("Closed", "CLOSED", "#374151", False, True, 6),
        ),
        "transitions": (
            ("New", "Triaged", "Triage Bug"),
            ("Triaged", "In Development", "Start Fixing"),
            ("In Development", "Ready for QA", "Submit to QA"),
            ("Ready for QA", "Verified", "QA Verified"),
            ("Ready for QA", "In Development", "QA Failed"),
            ("Verified", "Closed", "Close Bug"),
            ("Closed", "Triaged", "Reopen Bug"),
        ),
    },
    {
        "entity_type": "TEST_CASE",
        "name": "Standard Test Case Workflow",
        "description": "Default global workflow for test cases",
        "states": (
            ("Draft", "OPEN", "#6B7280", True, False, 1),
            ("In Review", "UNDER_REVIEW", "#F59E0B", False, False, 2),
            ("Approved", "RESOLVED", "#10B981", False, False, 3),
            ("Deprecated", "CLOSED", "#EF4444", False, True, 4),
        ),
        "transitions": (
            ("Draft", "In Review", "Submit for Review"),
            ("In Review", "Approved", "Approve"),
            ("In Review", "Draft", "Request Changes"),
            ("Approved", "Deprecated", "Deprecate"),
            ("Deprecated", "Draft", "Reactivate"),
        ),
    },
    {
        "entity_type": "TEST_RUN",
        "name": "Standard Test Run Workflow",
        "description": "Global default workflow for test runs: Planned -> In Progress -> Completed",
        "states": (
            ("Planned", "OPEN", "#6B7280", True, False, 1),
            ("In Progress", "IN_PROGRESS", "#3B82F6", False, False, 2),
            ("Paused", "IN_PROGRESS", "#F59E0B", False, False, 3),
            ("Completed", "RESOLVED", "#10B981", False, True, 4),
            ("Aborted", "CLOSED", "#EF4444", False, True, 5),
        ),
        "transitions": (
            ("Planned", "In Progress", "Start Run"),
            ("In Progress", "Paused", "Pause Run"),
            ("Paused", "In Progress", "Resume Run"),
            ("In Progress", "Completed", "Complete Run"),
            ("Paused", "Completed", "Complete Run"),
            ("Planned", "Aborted", "Abort Run"),
            ("In Progress", "Aborted", "Abort Run"),
        ),
    },
)


def _visible_scope(model: type, tenant_id: Optional[UUID]):
    if tenant_id is not None:
        return or_(model.tenant_id == tenant_id, model.tenant_id.is_(None))
    return model.tenant_id.is_(None)


def ensure_default_project_lookups(
    db: Session,
    tenant_id: Optional[UUID] = None,
    *,
    commit: bool = True,
) -> bool:
    """Seed baseline global project lookup tables if no active rows are visible."""
    changed = False
    for model, default_names in DEFAULT_PROJECT_LOOKUPS:
        has_active = (
            db.query(model.id)
            .filter(_visible_scope(model, tenant_id), model.is_active.is_(True))
            .first()
        )
        if has_active is not None:
            continue

        existing_globals = db.query(model).filter(model.tenant_id.is_(None)).all()
        by_lower = {(r.name or "").strip().lower(): r for r in existing_globals}

        for name in default_names:
            existing = by_lower.get(name.lower())
            if existing is not None:
                if not existing.is_active:
                    existing.is_active = True
                    changed = True
            else:
                db.add(model(id=uuid.uuid4(), tenant_id=None, name=name, is_active=True))
                changed = True

    if changed:
        if commit:
            db.commit()
        else:
            db.flush()
    return changed


def ensure_default_plans(db: Session, *, commit: bool = True) -> bool:
    """Seed baseline subscription plans if no active plans exist."""
    if db.query(Plan.id).filter(Plan.is_active.is_(True)).first() is not None:
        return False

    changed = False
    existing_by_code = {
        (p.code or "").strip().lower(): p
        for p in db.query(Plan).all()
    }
    for spec in DEFAULT_PLANS:
        existing = existing_by_code.get(spec["code"].lower())
        if existing is not None:
            if not existing.is_active:
                existing.is_active = True
                changed = True
        else:
            db.add(Plan(id=uuid.uuid4(), is_active=True, **spec))
            changed = True

    if changed:
        if commit:
            db.commit()
        else:
            db.flush()
    return changed


def ensure_default_master_data(db: Session, *, commit: bool = True) -> bool:
    """Seed baseline global master data options for any category lacking active global rows."""
    changed = False
    for category, items in DEFAULT_MASTER_DATA.items():
        has_active_global = (
            db.query(MasterDataOption.id)
            .filter(
                MasterDataOption.category == category,
                MasterDataOption.tenant_id.is_(None),
                MasterDataOption.project_id.is_(None),
                MasterDataOption.is_active.is_(True),
            )
            .first()
        )
        if has_active_global is not None:
            continue

        existing_globals = (
            db.query(MasterDataOption)
            .filter(
                MasterDataOption.category == category,
                MasterDataOption.tenant_id.is_(None),
                MasterDataOption.project_id.is_(None),
            )
            .all()
        )
        by_code = {(opt.code or "").strip().upper(): opt for opt in existing_globals}

        for code, display_name, color_hex, sort_order in items:
            existing = by_code.get(code.upper())
            if existing is not None:
                if not existing.is_active:
                    existing.is_active = True
                    changed = True
            else:
                db.add(
                    MasterDataOption(
                        id=uuid.uuid4(),
                        tenant_id=None,
                        project_id=None,
                        category=category,
                        code=code,
                        display_name=display_name,
                        color_hex=color_hex,
                        sort_order=sort_order,
                        is_system=True,
                        is_active=True,
                    )
                )
                changed = True

    if changed:
        if commit:
            db.commit()
        else:
            db.flush()
    return changed


def ensure_default_workflows(db: Session, *, commit: bool = True) -> bool:
    """
    Seed global default workflows (ISSUE, BUG, TEST_CASE, TEST_RUN) with states and
    transitions whenever an entity type lacks an active global workflow.
    """
    changed = False
    for wf_spec in DEFAULT_WORKFLOWS:
        entity_type = wf_spec["entity_type"]
        has_active_global = (
            db.query(Workflow.id)
            .filter(
                Workflow.entity_type == entity_type,
                Workflow.tenant_id.is_(None),
                Workflow.project_id.is_(None),
                Workflow.is_active.is_(True),
            )
            .first()
        )
        if has_active_global is not None:
            continue

        wf = (
            db.query(Workflow)
            .filter(
                Workflow.name == wf_spec["name"],
                Workflow.tenant_id.is_(None),
                Workflow.project_id.is_(None),
            )
            .first()
        )
        if wf is None:
            wf = Workflow(
                id=uuid.uuid4(),
                tenant_id=None,
                project_id=None,
                name=wf_spec["name"],
                entity_type=entity_type,
                description=wf_spec["description"],
                is_default=True,
                is_active=False,
            )
            db.add(wf)
            db.flush()
            changed = True

        existing_states = (
            db.query(WorkflowState)
            .filter(WorkflowState.workflow_id == wf.id)
            .all()
        )
        state_by_name = {s.name: s for s in existing_states}
        has_initial = any(s.is_initial for s in existing_states)

        for name, category, color_hex, is_initial, is_terminal, sort_order in wf_spec["states"]:
            if name not in state_by_name:
                state = WorkflowState(
                    id=uuid.uuid4(),
                    workflow_id=wf.id,
                    name=name,
                    state_category=category,
                    color_hex=color_hex,
                    is_initial=is_initial and not has_initial,
                    is_terminal=is_terminal,
                    sort_order=sort_order,
                )
                db.add(state)
                state_by_name[name] = state
                if state.is_initial:
                    has_initial = True
                changed = True
        db.flush()

        existing_edges = {
            (t.from_state_id, t.to_state_id)
            for t in db.query(WorkflowTransition)
            .filter(WorkflowTransition.workflow_id == wf.id)
            .all()
        }
        for from_name, to_name, label in wf_spec["transitions"]:
            from_state = state_by_name.get(from_name)
            to_state = state_by_name.get(to_name)
            if from_state and to_state and (from_state.id, to_state.id) not in existing_edges:
                db.add(
                    WorkflowTransition(
                        id=uuid.uuid4(),
                        workflow_id=wf.id,
                        from_state_id=from_state.id,
                        to_state_id=to_state.id,
                        name=label,
                    )
                )
                existing_edges.add((from_state.id, to_state.id))
                changed = True
        db.flush()

        if not wf.is_default or not wf.is_active:
            wf.is_default = True
            wf.is_active = True
            db.flush()
            changed = True

    if changed:
        if commit:
            db.commit()
        else:
            db.flush()
    return changed


def seed_all_baseline_data(db: Session) -> Dict[str, bool]:
    """Run all baseline global seeders in one pass."""
    return {
        "project_lookups": ensure_default_project_lookups(db),
        "plans": ensure_default_plans(db),
        "master_data": ensure_default_master_data(db),
        "workflows": ensure_default_workflows(db),
    }


def safe_seed_all_baseline_data(db: Session) -> Dict[str, bool]:
    """Startup-safe wrapper running each seeder independently without failing boot."""
    results: Dict[str, bool] = {}
    for key, fn in (
        ("project_lookups", ensure_default_project_lookups),
        ("plans", ensure_default_plans),
        ("master_data", ensure_default_master_data),
        ("workflows", ensure_default_workflows),
    ):
        try:
            seeded = fn(db)
            results[key] = seeded
            if seeded:
                logger.info("Seeded baseline %s defaults.", key)
        except Exception as exc:
            db.rollback()
            results[key] = False
            logger.warning("Skipped baseline %s seeding on startup: %s", key, exc)
    return results


def run_seed() -> None:
    db = SessionLocal()
    try:
        summary = seed_all_baseline_data(db)

        methodologies = [
            r.name
            for r in db.query(ProjectMethodology)
            .filter(ProjectMethodology.is_active.is_(True))
            .all()
        ]
        statuses_count = db.query(ProjectStatus).filter(ProjectStatus.is_active.is_(True)).count()
        priorities_count = db.query(ProjectPriority).filter(ProjectPriority.is_active.is_(True)).count()
        types_count = db.query(ProjectType).filter(ProjectType.is_active.is_(True)).count()
        plans_count = db.query(Plan).filter(Plan.is_active.is_(True)).count()
        global_master_count = (
            db.query(MasterDataOption)
            .filter(
                MasterDataOption.tenant_id.is_(None),
                MasterDataOption.project_id.is_(None),
                MasterDataOption.is_active.is_(True),
            )
            .count()
        )
        global_workflows = [
            f"{w.entity_type} ({w.name})"
            for w in db.query(Workflow)
            .filter(
                Workflow.tenant_id.is_(None),
                Workflow.project_id.is_(None),
                Workflow.is_active.is_(True),
            )
            .all()
        ]

        print("Seed changes applied:", summary)
        print(f"Active methodologies ({len(methodologies)}): {methodologies}")
        print(f"Active project statuses: {statuses_count}, priorities: {priorities_count}, types: {types_count}")
        print(f"Active plans: {plans_count}")
        print(f"Active global master data options: {global_master_count}")
        print(f"Active global workflows ({len(global_workflows)}): {global_workflows}")
    except Exception as exc:
        db.rollback()
        print(f"Error seeding baseline data: {exc}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    run_seed()
