import XCTest

/// Uses bundled synthetic pages; never creates a build or calls a model.
final class OfflineQAToolkitUITest: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    private func control(_ identifier: String, app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any).matching(identifier: identifier).firstMatch
    }

    private func launch(_ app: XCUIApplication) {
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 8))
        let welcome = app.buttons["enterAppButton"]
        if welcome.waitForExistence(timeout: 3) {
            tapReady(welcome)
            XCTAssertTrue(welcome.waitForNonExistence(timeout: 5), "One tap should open Petrable")
        }
    }

    // During a cold start the accessibility tree can precede hit testing.
    // Use one deliberate touch on a ready control rather than retrying taps.
    private func tapReady(_ button: XCUIElement) {
        let ready = XCTNSPredicateExpectation(predicate: NSPredicate(format: "isHittable == true"), object: button)
        XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 5), .completed)
        button.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).press(forDuration: 0.1)
    }

    private func home() -> XCUIApplication {
        let app = XCUIApplication()
        launch(app)
        let tab = app.buttons["workspace-build"]
        XCTAssertTrue(tab.waitForExistence(timeout: 8))
        tab.tap()
        XCTAssertTrue(app.buttons["modelMenu"].waitForExistence(timeout: 5))
        return app
    }

    private func capture(_ name: String, app: XCUIApplication) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func reveal(_ element: XCUIElement, app: XCUIApplication, downFirst: Bool = true) {
        // Native menus may grow upwards from the composer. Their reported
        // collection frame can extend beyond the screen; drag inside the
        // visible menu rows, checking both directions rather than the page.
        for attempt in 0..<18 {
            if element.exists && element.isHittable { return }
            let menu = app.collectionViews.firstMatch
            // A Menu can start presenting after the tap returns. Wait for a
            // real row before measuring the visible part of its collection.
            guard menu.buttons.firstMatch.exists || menu.buttons.firstMatch.waitForExistence(timeout: 3) else {
                XCTFail("Expected an open, scrollable menu")
                return
            }
            if element.exists && element.isHittable { return }
            let rows = menu.buttons.allElementsBoundByIndex.filter { $0.isHittable }
            let bounds = rows.reduce(CGRect.null) { $0.union($1.frame) }.intersection(app.frame)
            guard !bounds.isNull && bounds.height > 60 else {
                XCTFail("Expected visible menu rows")
                return
            }
            let x = bounds.midX - app.frame.minX
            let upper = bounds.minY + bounds.height * 0.25 - app.frame.minY
            let lower = bounds.minY + bounds.height * 0.75 - app.frame.minY
            let origin = app.coordinate(withNormalizedOffset: .zero)
            let down = attempt < 6 ? downFirst : !downFirst
            origin.withOffset(CGVector(dx: x, dy: down ? upper : lower))
                .press(forDuration: 0.05, thenDragTo: origin.withOffset(CGVector(dx: x, dy: down ? lower : upper)))
        }
        XCTAssertTrue(element.exists && element.isHittable, "Menu option must be reachable")
    }

    private func tapVisibleMenu(_ element: XCUIElement, app: XCUIApplication) {
        XCTAssertTrue(element.waitForExistence(timeout: 3))
        XCTAssertTrue(app.frame.contains(element.frame), "Control must be inside the visible app")
        // SwiftUI Menu is exposed as both Button and PopUpButton by this SDK.
        // A real centre tap avoids XCTest's incompatible AX-scroll action.
        element.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    }

    func testExistingModelAndSkillMenusRemainUsable() {
        let app = home()
        capture("restored-home", app: app)
        tapVisibleMenu(app.buttons["modelMenu"], app: app)
        for name in ["Gemini Pro", "Gemini Flash", "GPT-OSS 20B", "GPT-OSS 120B", "GitHub Models", "Nemotron 3.5", "Cerebras", "Llama 3.1 8B"] {
            XCTAssertTrue(app.buttons[name].exists, "Missing existing model: \(name)")
        }
        capture("restored-model-menu", app: app)
        tapVisibleMenu(app.buttons["model-option-free-balanced"], app: app)
        XCTAssertTrue(app.buttons["modelMenu"].label.contains("Gemini Flash"))

        tapVisibleMenu(app.buttons["skillMenu"], app: app)
        let reverse = app.buttons["Reverse Engineer"]
        XCTAssertTrue(reverse.waitForExistence(timeout: 3))
        capture("restored-skills-menu", app: app)
        tapVisibleMenu(reverse, app: app)
        XCTAssertEqual(app.buttons["skillMenu"].value as? String, "reverse-engineer")
        tapVisibleMenu(app.buttons["skillMenu"], app: app)
        let quality = app.buttons["Test Engineering (COCO)"]
        reveal(quality, app: app)
        let lifecycle = app.buttons["ML Lifecycle (Qualisense)"]
        reveal(lifecycle, app: app)
        XCTAssertTrue(lifecycle.exists && lifecycle.isHittable)
        let knowledge = app.buttons["Knowledge (Qualibuddy)"]
        reveal(knowledge, app: app)
        XCTAssertTrue(knowledge.exists && knowledge.isHittable)
        capture("restored-quality-tools", app: app)
        reveal(quality, app: app, downFirst: false)
        tapVisibleMenu(quality, app: app)
        XCTAssertEqual(app.buttons["skillMenu"].value as? String, "reverse-engineer,tests")
        tapVisibleMenu(app.buttons["skillMenu"], app: app)
        let clear = app.buttons["Clear skills"]
        reveal(clear, app: app)
        tapVisibleMenu(clear, app: app)
        XCTAssertEqual(app.buttons["skillMenu"].value as? String, "none")
    }

    func testReverseEngineeringPresetAndExistingToolbox() {
        let app = home()
        tapVisibleMenu(app.buttons["homePlusMenu"], app: app)
        let preset = app.buttons["Reverse Engineer a Site"]
        reveal(preset, app: app)
        tapVisibleMenu(preset, app: app)
        XCTAssertEqual(control("promptField", app: app).value as? String, "Reverse engineer this site and rebuild it: ")
        XCTAssertEqual(app.buttons["skillMenu"].value as? String, "reverse-engineer")
        // Opening tools must not submit the prepared prompt or call a model.
        tapVisibleMenu(app.buttons["toolboxMenu"], app: app)
        for label in ["Remix an app…", "Idea inbox", "My brand", "Add model…"] {
            XCTAssertTrue(app.buttons[label].exists, "Missing existing toolbox action: \(label)")
        }
        app.buttons["My brand"].tap()
        XCTAssertTrue(app.navigationBars["My brand"].waitForExistence(timeout: 3))
    }
    func testArgusGuideSearchPreservesExistingBuilderState() {
        let app = home()
        let prompt = control("promptField", app: app)
        prompt.tap()
        prompt.typeText("Keep my existing idea")
        let modelBefore = app.buttons["modelMenu"].label
        tapVisibleMenu(app.buttons["toolboxMenu"], app: app)
        tapVisibleMenu(app.buttons["openArgusGuide"], app: app)
        XCTAssertTrue(app.navigationBars["Argus app guide"].waitForExistence(timeout: 5))
        for category in ["build", "skills", "projects", "demos", "inspector", "argus"] {
            let row = control("argus-category-" + category, app: app)
            XCTAssertTrue(row.exists && row.isHittable, "Default categories must be visible without scrolling")
        }
        control("argus-category-build", app: app).tap()
        XCTAssertTrue(control("argus-feature-build.models", app: app).waitForExistence(timeout: 3))
        let categoryBack = app.navigationBars["Build"].buttons["Argus app guide"]
        XCTAssertTrue(categoryBack.waitForExistence(timeout: 3))
        categoryBack.tap()
        let search = app.searchFields.firstMatch
        if !search.exists { app.swipeDown() }
        XCTAssertTrue(search.waitForExistence(timeout: 3))
        search.tap()
        search.typeText("reverse engineering")
        let feature = control("argus-feature-skill.reverse-engineer", app: app)
        XCTAssertTrue(feature.waitForExistence(timeout: 3))
        feature.tap()
        capture("argus-feature-guide", app: app)
        XCTAssertTrue(app.navigationBars["Reverse Engineer"].waitForExistence(timeout: 3))
        let firstStep = control("argus-step-skill.reverse-engineer-0", app: app)
        XCTAssertTrue(firstStep.waitForExistence(timeout: 3))
        XCTAssertEqual(firstStep.label, "Open the wand skill menu.")
        let back = app.navigationBars["Reverse Engineer"].buttons["Argus app guide"]
        XCTAssertTrue(back.waitForExistence(timeout: 3))
        back.tap()
        // Active search hides Done. iOS 26 exposes the dismissal icon as
        // Close. Older navigation bars show Cancel.
        let guide = app.navigationBars["Argus app guide"]
        let closeSearch = guide.buttons.matching(NSPredicate(format: "label IN %@", ["Close", "Cancel"])).firstMatch
        if closeSearch.exists { closeSearch.tap() }
        XCTAssertTrue(app.buttons["argusDoneButton"].waitForExistence(timeout: 3))
        app.buttons["argusDoneButton"].tap()
        XCTAssertTrue(app.buttons["modelMenu"].waitForExistence(timeout: 3))
        XCTAssertEqual(app.buttons["modelMenu"].label, modelBefore)
        XCTAssertEqual(control("promptField", app: app).value as? String, "Keep my existing idea")
        capture("argus-return-to-builder", app: app)
    }

    private func toolkit() -> XCUIApplication {
        let app = XCUIApplication()
        launch(app)
        let tab = app.buttons["workspace-demos"]
        XCTAssertTrue(tab.waitForExistence(timeout: 8))
        tab.tap()
        XCTAssertTrue(app.buttons["demo-checkout"].waitForExistence(timeout: 5))
        capture("restored-demo-toolkit", app: app)
        return app
    }

    func testLiveArgusRetainsFixedRequestAndOriginalBuilder() {
        let app = XCUIApplication()
        app.launchEnvironment["PETRABLE_ARGUS_FIXTURE"] = "1"
        launch(app)
        XCTAssertTrue(app.buttons["workspace-build"].waitForExistence(timeout: 8))
        app.buttons["workspace-build"].tap()
        let model = app.buttons["modelMenu"].label
        XCTAssertTrue(app.buttons["openArgusShortcut"].isHittable, "Argus must be visible on the first Build screen")
        let prompt = control("promptField", app: app)
        prompt.tap(); prompt.typeText("Retain my live integration draft")
        tapVisibleMenu(app.buttons["toolboxMenu"], app: app)
        tapVisibleMenu(app.buttons["openArgusGuide"], app: app)
        XCTAssertTrue(app.buttons["openLiveArgus"].waitForExistence(timeout: 5))
        app.buttons["openLiveArgus"].tap()
        XCTAssertTrue(app.buttons["argusConnect"].waitForExistence(timeout: 3))
        app.buttons["argusConnect"].tap()
        XCTAssertTrue(app.staticTexts["Argus connected"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["argusAsk"].isHittable, "Main action must not require scrolling through policy text")
        app.buttons["argusAsk"].tap()
        let response = control("argusLiveAnswer", app: app)
        XCTAssertTrue(response.waitForExistence(timeout: 8))
        XCTAssertTrue(response.label.contains("Synthetic acceptance:"))
        XCTAssertTrue(app.buttons["argusFullAnswer"].isHittable, "Full answer remains reachable from its short preview")
        capture("argus-native-protocol-fixture", app: app)
        app.navigationBars["Live Argus"].buttons["Argus app guide"].tap()
        app.buttons["argusDoneButton"].tap()
        XCTAssertTrue(app.buttons["modelMenu"].waitForExistence(timeout: 3))
        XCTAssertEqual(app.buttons["modelMenu"].label, model)
        XCTAssertEqual(control("promptField", app: app).value as? String, "Retain my live integration draft")
    }

    func testBundledCheckoutAndIsolatedReset() {
        let app = toolkit()
        tapVisibleMenu(control("demo-checkout", app: app), app: app)
        XCTAssertTrue(app.buttons["resetDemoButton"].waitForExistence(timeout: 5))
        let apply = app.webViews.buttons["Apply 20% discount"]
        XCTAssertTrue(apply.waitForExistence(timeout: 10))
        let total = app.webViews.staticTexts["Total: £100.00"]
        XCTAssertTrue(total.waitForExistence(timeout: 5))
        let checklist = app.staticTexts["Rehearsal checklist · manual observations"]
        XCTAssertLessThan(total.frame.maxY, checklist.frame.minY, "The total must fit above the checklist")
        tapReady(apply)
        XCTAssertTrue(app.webViews.staticTexts["Total: £60.00"].waitForExistence(timeout: 3))
        tapReady(app.webViews.switches["Use corrected behaviour"])
        tapReady(apply)
        XCTAssertTrue(app.webViews.staticTexts["Total: £80.00"].waitForExistence(timeout: 3))
        capture("corrected-checkout", app: app)
        app.buttons["resetDemoButton"].tap()
        XCTAssertTrue(app.webViews.staticTexts["Total: £100.00"].waitForExistence(timeout: 5))
    }

    func testRealWebKitBridgeCapturesLevelsWithoutContents() {
        let app = toolkit()
        tapVisibleMenu(control("demo-checkout", app: app), app: app)
        XCTAssertTrue(app.buttons["resetDemoButton"].waitForExistence(timeout: 5))
        let apply = app.webViews.buttons["Apply 20% discount"]
        XCTAssertTrue(apply.waitForExistence(timeout: 10))
        tapReady(apply)
        let evidence = app.buttons["demoEvidenceButton"]
        XCTAssertTrue(evidence.isHittable)
        XCTAssertLessThanOrEqual(evidence.frame.maxY, app.buttons["workspace-demos"].frame.minY,
                                 "Demo controls must remain above workspace navigation")
        tapVisibleMenu(evidence, app: app)
        XCTAssertTrue(app.staticTexts["Console · warn"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["Synthetic checkout exercised"].exists)
    }
}
