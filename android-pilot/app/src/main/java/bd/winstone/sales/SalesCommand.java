package bd.winstone.sales;

import java.util.Locale;

enum SalesCommand {
    TODAY("/today", "আজকের কাজ", "today", "show my tasks", "আজকের কাজ দেখাও", "ফলোআপ দেখাও"),
    LEADS("/leads", "আমার লিড", "leads", "my leads", "show my leads", "আমার লিড দেখাও"),
    CALLS("/calls", "কল লগ", "calls", "call log", "open call log", "কল লগ খুলুন", "কল লগ দেখাও"),
    INTELLIGENCE("/intelligence", "সেলস পরামর্শ", "intelligence", "sales coaching", "সেলস পরামর্শ দেখাও"),
    MANAGEMENT("/command-center", "কমান্ড সেন্টার", "command center", "কমান্ড সেন্টার খুলুন");

    final String path;
    final String label;
    private final String[] aliases;

    SalesCommand(String path, String label, String... aliases) {
        this.path = path;
        this.label = label;
        this.aliases = aliases;
    }

    static SalesCommand parse(String raw) {
        if (raw == null || raw.length() > 180) return null;
        String query = raw.trim().toLowerCase(Locale.ROOT)
                .replaceAll("[।.!?]+$", "").replaceAll("\\s+", " ").trim();
        for (SalesCommand command : values()) {
            if (command.label.equals(query)) return command;
            for (String alias : command.aliases)
                if (alias.equals(query)) return command;
        }
        return null;
    }
}
