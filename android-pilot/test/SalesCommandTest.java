package bd.winstone.sales;

public class SalesCommandTest {
    public static void main(String[] args) {
        for (SalesCommand target : SalesCommand.values()) check(SalesCommand.parse(target.label) == target);
        check(SalesCommand.parse(" Show   MY tasks! ") == SalesCommand.TODAY);
        check(SalesCommand.parse("কল লগ খুলুন।") == SalesCommand.CALLS);
        check(SalesCommand.parse(null) == null);
        check(SalesCommand.parse("") == null);
        check(SalesCommand.parse("https://example.org/calls") == null);
        check(SalesCommand.parse("delete all my leads") == null);
        check(SalesCommand.parse("leads".repeat(60)) == null);
    }

    private static void check(boolean valid) {
        if (!valid) throw new AssertionError("Unexpected command mapping");
    }
}
