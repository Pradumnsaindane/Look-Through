import React from 'react';
import { LookThroughMark } from '../brand/LookThroughMark';
import { Sun, Moon, Menu } from 'lucide-react';
import { useReveal } from './useReveal';

export const DarkProductSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();

  return (
    <section id="product-overview" ref={ref} className="story-section story-dark" aria-labelledby="lp-dark-product-title">
      <div className="lp-label">Product overview</div>
      <div className="story-split-heading">
        <h2 id="lp-dark-product-title" className="lp-h2">The workspace, layered.</h2>
        <p className="lp-reveal">
          A single view that brings together tasks, projects, and decisions — with AI that prepares
          recommendations you can review and approve before anything moves.
        </p>
      </div>

      <div className="lp-dashboard-preview">
        <div className="lp-dashboard-chassis">
          <div className="lp-dashboard-header">
            <div className="lp-dashboard-brand">
              <LookThroughMark showWordmark className="lp-t-accent" />
              <span className="lp-dink">Prisma</span>
            </div>
            <div className="lp-dashboard-actions">
              <button type="button" className="lp-icon-btn lp-theme-toggle" aria-label="Switch to light mode">
                <Sun className="lp-moon-icon" aria-hidden="true" />
                <Moon className="lp-sun-icon" aria-hidden="true" />
              </button>
              <button type="button" className="lp-icon-btn lp-small-menu" aria-label="Open menu">
                <Menu size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lp-dashboard-body">
            <div className="lp-nav-bar">
              <span className="lp-nav-item active">Overview</span>
              <span className="lp-nav-item">Tasks</span>
              <span className="lp-nav-item">Projects</span>
              <span className="lp-nav-item">Learning</span>
            </div>

            <div className="lp-main-panel">
              <div className="lp-stat-row">
                <div className="lp-stat">
                  <small>Active tasks</small>
                  <strong>12</strong>
                </div>
                <div className="lp-stat">
                  <small>Projects active</small>
                  <strong>05</strong>
                </div>
                <div className="lp-stat">
                  <small>Upcoming meetings</small>
                  <strong>03</strong>
                </div>
              </div>

              <div className="lp-task-list">
                <div className="lp-task-item">
                  <span className="lp-task-dot crit" />
                  <strong>Finalize Q4 budget</strong>
                  <span>Due today</span>
                </div>
                <div className="lp-task-item">
                  <span className="lp-task-dot high" />
                  <strong>Review contractor agreements</strong>
                  <span>Due Friday</span>
                </div>
                <div className="lp-task-item">
                  <span className="lp-task-dot ok" />
                  <strong>Sprint retro preparation</strong>
                  <span>In progress</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lp-feature-columns">
          <div className="lp-feature-col">
            <h4>AI-assisted prioritization</h4>
            <p>The assistant reviews authorized records and ranks tasks by impact, so you always work on what matters most.</p>
          </div>
          <div className="lp-feature-col">
            <h4>Meeting-task-links</h4>
            <p>Every task automatically connects to its source meeting, project, and decision — no manual linking required.</p>
          </div>
          <div className="lp-feature-col">
            <h4>Approval-stepped AI</h4>
            <p>Suggestions are prepared for your review. Nothing executes until you approve.</p>
          </div>
        </div>
      </div>
    </section>
  );
};
export default DarkProductSection;
