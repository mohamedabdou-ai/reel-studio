import React from "react";

/** The page an export is drawn on: English, and with no styles at all. Nothing of the editor's type, colours or reset reaches the film inside (app.css, `.rv-film`). */
export const BarePage: React.FC<{ children?: React.ReactNode }> = ({ children }) => <div className="rv-film" lang="en" dir="ltr">{children}</div>;
